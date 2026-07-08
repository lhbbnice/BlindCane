var walkingRouteService = require('../walkingRouteService');
var commandSender = require('./commandSender');
var trackerFactory = require('./tracker');
var turnPointService = require('./turnPointService');
var deviceNavigationConstants = require('../constants/deviceNavigation');
var locationUtils = require('../location');

function buildError(message, extra) {
    var error = {
        message: message
    };

    if (extra) {
        Object.keys(extra).forEach(function(key) {
            error[key] = extra[key];
        });
    }

    return error;
}

function createRouteId() {
    return 'route_' + Date.now();
}

function calculateDistanceToNextTurn(currentLocation, nextTurnPoint) {
    var offset;

    if (!currentLocation || !nextTurnPoint) {
        return NaN;
    }

    offset = locationUtils.calculateCoordinateOffset(
        currentLocation.latitude,
        currentLocation.longitude,
        nextTurnPoint.latitude,
        nextTurnPoint.longitude
    );

    return offset.distance;
}

function cloneTurnPoint(turnPoint) {
    if (!turnPoint) {
        return null;
    }

    return {
        index: turnPoint.index,
        routeIndex: turnPoint.routeIndex,
        latitude: turnPoint.latitude,
        longitude: turnPoint.longitude,
        wgs84Latitude: turnPoint.wgs84Latitude,
        wgs84Longitude: turnPoint.wgs84Longitude,
        instruction: turnPoint.instruction
    };
}

function cloneDestination(destination) {
    if (!destination) {
        return null;
    }

    return {
        id: destination.id,
        title: destination.title,
        latitude: destination.latitude,
        longitude: destination.longitude
    };
}

function createDeviceNavigationManager() {
    var tracker = trackerFactory.createDeviceNavigationTracker();
    var autoSending = false;
    var state = {
        routeId: '',
        route: null,
        routePoints: [],
        destination: null,
        turnPoints: [],
        nextTurnIndex: 0,
        trackingActive: false
    };

    function resetState() {
        tracker.stop();
        autoSending = false;
        state.routeId = '';
        state.route = null;
        state.routePoints = [];
        state.destination = null;
        state.turnPoints = [];
        state.nextTurnIndex = 0;
        state.trackingActive = false;
    }

    function getState() {
        return {
            routeId: state.routeId,
            route: state.route,
            routePoints: state.routePoints.slice(),
            destination: cloneDestination(state.destination),
            turnPoints: state.turnPoints.map(cloneTurnPoint),
            nextTurnIndex: state.nextTurnIndex,
            nextTurnPoint: cloneTurnPoint(state.turnPoints[state.nextTurnIndex] || null),
            trackingActive: state.trackingActive
        };
    }

    function planRoute(options) {
        var destination;
        var fromLatitude;
        var fromLongitude;

        options = options || {};
        destination = options.destination;
        fromLatitude = options.fromLatitude;
        fromLongitude = options.fromLongitude;

        if (!destination || !locationUtils.isValidCoordinate(destination.latitude, destination.longitude)) {
            if (options.fail) {
                options.fail(buildError(deviceNavigationConstants.messages.destinationUnavailable));
            }
            if (options.complete) {
                options.complete();
            }
            return;
        }

        if (!locationUtils.isValidCoordinate(fromLatitude, fromLongitude)) {
            if (options.fail) {
                options.fail(buildError('设备坐标无效，请先刷新设备位置'));
            }
            if (options.complete) {
                options.complete();
            }
            return;
        }

        walkingRouteService.requestWalkingRoute({
            fromLatitude: fromLatitude,
            fromLongitude: fromLongitude,
            toLatitude: destination.latitude,
            toLongitude: destination.longitude,
            success: function(result) {
                var rawTurnPoints = turnPointService.extractTurnPoints(result.route, result.points);
                var routeId = createRouteId();

                state.routeId = routeId;
                state.route = result.route;
                state.routePoints = result.points || [];
                state.destination = cloneDestination(destination);
                state.nextTurnIndex = 0;
                state.trackingActive = false;
                tracker.stop();
                autoSending = false;

                turnPointService.enrichTurnPointsWithWgs84(rawTurnPoints, {
                    success: function(enrichedTurnPoints) {
                        if (state.routeId !== routeId) {
                            return;
                        }

                        state.turnPoints = enrichedTurnPoints;

                        if (options.success) {
                            options.success({
                                routeId: state.routeId,
                                route: state.route,
                                points: state.routePoints.slice(),
                                destination: cloneDestination(destination),
                                turnPoints: state.turnPoints.map(cloneTurnPoint),
                                nextTurnPoint: cloneTurnPoint(state.turnPoints[0] || null)
                            });
                        }
                    },
                    fail: function() {
                        if (state.routeId !== routeId) {
                            return;
                        }

                        state.turnPoints = rawTurnPoints;

                        if (options.success) {
                            options.success({
                                routeId: state.routeId,
                                route: state.route,
                                points: state.routePoints.slice(),
                                destination: cloneDestination(destination),
                                turnPoints: state.turnPoints.map(cloneTurnPoint),
                                nextTurnPoint: cloneTurnPoint(state.turnPoints[0] || null)
                            });
                        }
                    }
                });
            },
            fail: function(err) {
                if (options.fail) {
                    options.fail(err);
                }
            },
            complete: function(res) {
                if (options.complete) {
                    options.complete(res);
                }
            }
        });
    }

    function sendNextTurnPoint(options) {
        var nextTurnPoint = state.turnPoints[state.nextTurnIndex];

        options = options || {};

        if (!nextTurnPoint) {
            if (options.fail) {
                options.fail(buildError(deviceNavigationConstants.messages.turnPointUnavailable));
            }
            if (options.complete) {
                options.complete();
            }
            return;
        }

        commandSender.sendTurnPoint({
            turnPoint: nextTurnPoint,
            destination: state.destination,
            routeId: state.routeId,
            success: function(res) {
                state.nextTurnIndex += 1;

                if (options.success) {
                    options.success({
                        response: res,
                        turnPoint: cloneTurnPoint(nextTurnPoint),
                        nextTurnPoint: cloneTurnPoint(state.turnPoints[state.nextTurnIndex] || null),
                        finished: state.nextTurnIndex >= state.turnPoints.length,
                        sentCount: state.nextTurnIndex,
                        totalTurnPoints: state.turnPoints.length
                    });
                }
            },
            fail: function(err) {
                if (options.fail) {
                    options.fail(err);
                }
            },
            complete: function(res) {
                if (options.complete) {
                    options.complete(res);
                }
            }
        });
    }

    function startTracking(options) {
        var trackingRouteId;
        var sendAheadThreshold;

        options = options || {};
        sendAheadThreshold = options.sendAheadThreshold || deviceNavigationConstants.TURN_POINT_PRE_SEND_THRESHOLD;

        if (!state.turnPoints.length) {
            if (options.fail) {
                options.fail(buildError(deviceNavigationConstants.messages.trackingUnavailable));
            }
            if (options.complete) {
                options.complete();
            }
            return;
        }

        state.trackingActive = true;
        autoSending = false;
        trackingRouteId = state.routeId;

        tracker.start({
            interval: options.interval,
            success: function() {
                if (options.success) {
                    options.success(getState());
                }
            },
            onLocation: function(currentLocation) {
                var nextTurnPoint = state.turnPoints[state.nextTurnIndex];
                var distanceToNextTurn;
                var nearestIndex;
                var remainingRoutePoints;

                if (!state.trackingActive || trackingRouteId !== state.routeId) {
                    return;
                }

                distanceToNextTurn = calculateDistanceToNextTurn(currentLocation, nextTurnPoint);

                nearestIndex = locationUtils.findNearestPointIndex(
                    state.routePoints,
                    currentLocation.latitude,
                    currentLocation.longitude
                );
                remainingRoutePoints = nearestIndex >= 0
                    ? state.routePoints.slice(nearestIndex)
                    : state.routePoints.slice();

                if (options.onLocationUpdate) {
                    options.onLocationUpdate({
                        currentLocation: currentLocation,
                        nextTurnPoint: cloneTurnPoint(nextTurnPoint),
                        nextTurnIndex: state.nextTurnIndex,
                        totalTurnPoints: state.turnPoints.length,
                        distanceToNextTurn: distanceToNextTurn,
                        reached: !isNaN(distanceToNextTurn)
                            && distanceToNextTurn <= (options.reachThreshold || deviceNavigationConstants.TURN_POINT_REACH_THRESHOLD),
                        remainingRoutePoints: remainingRoutePoints
                    });
                }

                if (!nextTurnPoint || autoSending) {
                    return;
                }

                if (!turnPointService.isTurnPointReached(
                    currentLocation.latitude,
                    currentLocation.longitude,
                    nextTurnPoint,
                    sendAheadThreshold
                )) {
                    return;
                }

                autoSending = true;
                commandSender.sendTurnPoint({
                    turnPoint: nextTurnPoint,
                    destination: state.destination,
                    routeId: state.routeId,
                    success: function(res) {
                        var result;

                        if (!state.trackingActive || trackingRouteId !== state.routeId) {
                            autoSending = false;
                            return;
                        }

                        state.nextTurnIndex += 1;
                        autoSending = false;

                        result = {
                            response: res,
                            currentLocation: currentLocation,
                            turnPoint: cloneTurnPoint(nextTurnPoint),
                            nextTurnPoint: cloneTurnPoint(state.turnPoints[state.nextTurnIndex] || null),
                            finished: state.nextTurnIndex >= state.turnPoints.length,
                            sentCount: state.nextTurnIndex,
                            totalTurnPoints: state.turnPoints.length
                        };

                        if (options.onTurnPointSent) {
                            options.onTurnPointSent(result);
                        }

                        if (result.finished) {
                            tracker.stop();
                            state.trackingActive = false;

                            if (options.onFinish) {
                                options.onFinish(result);
                            }
                        }
                    },
                    fail: function(err) {
                        autoSending = false;

                        if (!state.trackingActive || trackingRouteId !== state.routeId) {
                            return;
                        }

                        if (options.onTrackingError) {
                            options.onTrackingError(err);
                        }
                    }
                });
            },
            onError: function(err) {
                if (!state.trackingActive || trackingRouteId !== state.routeId) {
                    return;
                }

                if (options.onTrackingError) {
                    options.onTrackingError(err);
                }
            }
        });
    }

    function stopTracking(options) {
        options = options || {};

        tracker.stop();
        autoSending = false;
        state.trackingActive = false;

        if (options.success) {
            options.success(getState());
        }

        if (options.complete) {
            options.complete();
        }
    }

    return {
        clearRoute: resetState,
        destroy: resetState,
        getState: getState,
        planRoute: planRoute,
        sendNextTurnPoint: sendNextTurnPoint,
        startTracking: startTracking,
        stopTracking: stopTracking
    };
}

module.exports = {
    createDeviceNavigationManager: createDeviceNavigationManager
};
