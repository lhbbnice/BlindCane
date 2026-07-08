var locationUtils = require('../location');
var deviceNavigationConstants = require('../constants/deviceNavigation');
var coordinateTranslator = require('../coordinateTranslator');

function normalizeInstruction(instruction) {
    if (instruction === undefined || instruction === null) {
        return '';
    }

    return String(instruction).trim();
}

function hasTurnKeyword(instruction) {
    var normalizedInstruction = normalizeInstruction(instruction);

    return deviceNavigationConstants.turnKeywords.some(function(keyword) {
        return normalizedInstruction.indexOf(keyword) !== -1;
    });
}

function resolveStepPoint(step, points, fallbackIndex) {
    var candidateIndexes = [];
    var point;

    if (!Array.isArray(points) || !points.length) {
        return null;
    }

    if (step && typeof step.polyline_idx === 'number') {
        candidateIndexes.push(step.polyline_idx);
    }

    if (step && typeof step.polylineIndex === 'number') {
        candidateIndexes.push(step.polylineIndex);
    }

    if (step && typeof step.polyline_index === 'number') {
        candidateIndexes.push(step.polyline_index);
    }

    if (typeof fallbackIndex === 'number') {
        candidateIndexes.push(fallbackIndex);
    }

    candidateIndexes.push(points.length - 1);

    while (candidateIndexes.length > 0) {
        point = points[candidateIndexes.shift()];
        if (point && locationUtils.isValidCoordinate(point.latitude, point.longitude)) {
            return point;
        }
    }

    return null;
}

function buildTurnPoint(step, point, index) {
    var instruction = normalizeInstruction(step && (step.instruction || step.act_desc || step.dir_desc));

    return {
        index: index,
        routeIndex: point.routeIndex,
        latitude: point.latitude,
        longitude: point.longitude,
        instruction: instruction
    };
}

function buildGeometryTurnPoint(point, routeIndex) {
    return {
        index: routeIndex,
        routeIndex: routeIndex,
        latitude: point.latitude,
        longitude: point.longitude,
        instruction: '路线转向点'
    };
}

function calculateDistance(fromPoint, toPoint) {
    var offset;

    if (!fromPoint || !toPoint) {
        return NaN;
    }

    offset = locationUtils.calculateCoordinateOffset(
        fromPoint.latitude,
        fromPoint.longitude,
        toPoint.latitude,
        toPoint.longitude
    );

    return offset.distance;
}

function findLookPoint(points, startIndex, direction, minDistance) {
    var distance = 0;
    var index = startIndex;
    var nextIndex;
    var segmentDistance;

    while (index > 0 && index < points.length - 1 && distance < minDistance) {
        nextIndex = index + direction;
        segmentDistance = calculateDistance(points[index], points[nextIndex]);
        distance += isNaN(segmentDistance) ? 0 : segmentDistance;
        index = nextIndex;
    }

    if (distance < minDistance) {
        return null;
    }

    return points[index];
}

function calculateTurnAngle(previousPoint, currentPoint, nextPoint) {
    var vectorA;
    var vectorB;
    var lengthA;
    var lengthB;
    var dot;
    var cosValue;

    if (!previousPoint || !currentPoint || !nextPoint) {
        return 0;
    }

    vectorA = locationUtils.calculateCoordinateOffset(
        previousPoint.latitude,
        previousPoint.longitude,
        currentPoint.latitude,
        currentPoint.longitude
    );
    vectorB = locationUtils.calculateCoordinateOffset(
        currentPoint.latitude,
        currentPoint.longitude,
        nextPoint.latitude,
        nextPoint.longitude
    );
    lengthA = Math.sqrt(vectorA.eastWest * vectorA.eastWest + vectorA.northSouth * vectorA.northSouth);
    lengthB = Math.sqrt(vectorB.eastWest * vectorB.eastWest + vectorB.northSouth * vectorB.northSouth);

    if (!lengthA || !lengthB || isNaN(lengthA) || isNaN(lengthB)) {
        return 0;
    }

    dot = vectorA.eastWest * vectorB.eastWest + vectorA.northSouth * vectorB.northSouth;
    cosValue = Math.max(-1, Math.min(1, dot / (lengthA * lengthB)));

    return Math.acos(cosValue) * 180 / Math.PI;
}

function hasNearbyTurnPoint(turnPoints, point, threshold) {
    return turnPoints.some(function(item) {
        return isNearPoint(item, point, threshold);
    });
}

function isNearPoint(sourcePoint, targetPoint, threshold) {
    var offset;

    if (!sourcePoint || !targetPoint) {
        return false;
    }

    offset = locationUtils.calculateCoordinateOffset(
        sourcePoint.latitude,
        sourcePoint.longitude,
        targetPoint.latitude,
        targetPoint.longitude
    );

    return !isNaN(offset.distance) && offset.distance <= threshold;
}

function deduplicateTurnPoints(turnPoints) {
    return (turnPoints || []).sort(function(a, b) {
        var aIndex = typeof a.routeIndex === 'number' ? a.routeIndex : a.index || 0;
        var bIndex = typeof b.routeIndex === 'number' ? b.routeIndex : b.index || 0;

        return aIndex - bIndex;
    }).reduce(function(result, item) {
        var previousItem = result[result.length - 1];

        if (!previousItem || !isNearPoint(previousItem, item, deviceNavigationConstants.TURN_POINT_DEDUPLICATE_THRESHOLD)) {
            result.push(item);
        }

        return result;
    }, []).map(function(item, index) {
        item.index = index;
        return item;
    });
}

function extractGeometryTurnPoints(points) {
    var turnPoints = [];
    var angleThreshold = deviceNavigationConstants.GEOMETRY_TURN_ANGLE_THRESHOLD;
    var lookDistance = deviceNavigationConstants.GEOMETRY_TURN_LOOK_DISTANCE;
    var minDistance = deviceNavigationConstants.GEOMETRY_TURN_MIN_DISTANCE;

    if (!Array.isArray(points) || points.length < 3) {
        return turnPoints;
    }

    points.forEach(function(point, index) {
        var previousPoint;
        var nextPoint;
        var angle;

        if (index <= 0 || index >= points.length - 1) {
            return;
        }

        previousPoint = findLookPoint(points, index, -1, lookDistance);
        nextPoint = findLookPoint(points, index, 1, lookDistance);
        angle = calculateTurnAngle(previousPoint, point, nextPoint);

        if (angle < angleThreshold) {
            return;
        }

        if (hasNearbyTurnPoint(turnPoints, point, minDistance)) {
            return;
        }

        turnPoints.push(buildGeometryTurnPoint(point, index));
    });

    return turnPoints;
}

function extractTurnPoints(route, points) {
    var steps = route && Array.isArray(route.steps) ? route.steps : [];
    var fallbackIndex = 1;
    var turnPoints = [];

    steps.forEach(function(step) {
        var point;

        if (!hasTurnKeyword(step && (step.instruction || step.act_desc || step.dir_desc))) {
            return;
        }

        point = resolveStepPoint(step, points, fallbackIndex);

        if (!point) {
            return;
        }

        point.routeIndex = points.indexOf(point);
        turnPoints.push(buildTurnPoint(step, point, turnPoints.length));
        fallbackIndex += 1;
    });

    turnPoints = turnPoints.concat(extractGeometryTurnPoints(points));

    return deduplicateTurnPoints(turnPoints);
}

function isTurnPointReached(currentLatitude, currentLongitude, turnPoint, threshold) {
    if (!turnPoint || !locationUtils.isValidCoordinate(currentLatitude, currentLongitude)) {
        return false;
    }

    return isNearPoint({
        latitude: currentLatitude,
        longitude: currentLongitude
    }, turnPoint, threshold || deviceNavigationConstants.TURN_POINT_REACH_THRESHOLD);
}

function formatTurnPoint(turnPoint) {
    if (!turnPoint) {
        return '';
    }

    return turnPoint.longitude + ',' + turnPoint.latitude;
}

function enrichTurnPointsWithWgs84(turnPoints, options) {
    options = options || {};

    if (!turnPoints.length) {
        if (options.success) {
            options.success(turnPoints);
        }
        if (options.complete) {
            options.complete();
        }
        return;
    }

    coordinateTranslator.translateTencentToWgs84Batch(turnPoints, {
        success: function(wgs84Points) {
            var enriched = turnPoints.map(function(tp, i) {
                var wgs84 = wgs84Points[i];
                return {
                    index: tp.index,
                    routeIndex: tp.routeIndex,
                    latitude: tp.latitude,
                    longitude: tp.longitude,
                    wgs84Latitude: wgs84 && locationUtils.isValidCoordinate(wgs84.latitude, wgs84.longitude) ? wgs84.latitude : tp.latitude,
                    wgs84Longitude: wgs84 && locationUtils.isValidCoordinate(wgs84.latitude, wgs84.longitude) ? wgs84.longitude : tp.longitude,
                    instruction: tp.instruction
                };
            });
            if (options.success) {
                options.success(enriched);
            }
        },
        fail: options.fail,
        complete: options.complete
    });
}

module.exports = {
    enrichTurnPointsWithWgs84: enrichTurnPointsWithWgs84,
    extractTurnPoints: extractTurnPoints,
    formatTurnPoint: formatTurnPoint,
    hasTurnKeyword: hasTurnKeyword,
    isTurnPointReached: isTurnPointReached
};
