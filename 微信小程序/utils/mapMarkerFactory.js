var locationUtils = require('./location');

function buildOriginMarker(latitude, longitude, originType) {
    if (originType !== 'phone') {
        return null;
    }

    return {
        id: 1,
        latitude: latitude,
        longitude: longitude,
        width: 28,
        height: 28,
        title: 'phone location',
        iconPath: '/images/map/手机.png'
    };
}

function buildDeviceLocationCircle(latitude, longitude) {
    return {
        latitude: latitude,
        longitude: longitude,
        color: '#FFFFFF',
        fillColor: '#18B566',
        radius: 6,
        strokeWidth: 2
    };
}

function buildRouteDestinationMarker(destination) {
    return {
        id: 2,
        latitude: destination.latitude,
        longitude: destination.longitude,
        width: 32,
        height: 32,
        title: destination.title || 'destination',
        iconPath: '/images/map/终点.png',
        label: {
            content: destination.title || 'destination',
            color: '#7A1F1F',
            fontSize: 10,
            anchorX: 0,
            anchorY: -32,
            borderWidth: 1,
            borderColor: '#F3A6A6',
            borderRadius: 10,
            bgColor: '#FFFFFF',
            padding: 4,
            textAlign: 'center'
        }
    };
}

function buildReferenceMarker(point) {
    return {
        id: point.id,
        latitude: point.latitude,
        longitude: point.longitude,
        width: 20,
        height: 20,
        iconPath: '/images/map/marker-pin.png',
        title: point.title,
        label: {
            content: point.title,
            color: point.color || '#1B4332',
            fontSize: 10,
            anchorX: 0,
            anchorY: -30,
            borderWidth: 1,
            borderColor: point.borderColor || '#8FD19E',
            borderRadius: 10,
            bgColor: point.bgColor || '#FFFFFF',
            padding: 4,
            textAlign: 'center'
        }
    };
}

function buildMarkers(options) {
    var markers = [];
    var routeDestination;

    options = options || {};
    routeDestination = options.routeDestination;

    if (locationUtils.isValidCoordinate(options.destinationLatitude, options.destinationLongitude)) {
        var originMarker = buildOriginMarker(
            options.destinationLatitude,
            options.destinationLongitude,
            options.originType
        );

        if (originMarker) {
            markers.push(originMarker);
        }
    }

    if (routeDestination
        && locationUtils.isValidCoordinate(routeDestination.latitude, routeDestination.longitude)) {
        markers.push(buildRouteDestinationMarker(routeDestination));
    }

    if (Array.isArray(options.referencePoints)) {
        options.referencePoints.forEach(function(point) {
            var duplicatesDestination;

            if (point && locationUtils.isValidCoordinate(point.latitude, point.longitude)) {
                duplicatesDestination = routeDestination
                    && Number(point.latitude) === Number(routeDestination.latitude)
                    && Number(point.longitude) === Number(routeDestination.longitude);

                if (!duplicatesDestination) {
                    markers.push(buildReferenceMarker(point));
                }
            }
        });
    }

    return markers;
}

function buildCircles(options) {
    options = options || {};

    if (options.originType === 'phone'
        || !locationUtils.isValidCoordinate(options.destinationLatitude, options.destinationLongitude)) {
        return [];
    }

    return [buildDeviceLocationCircle(options.destinationLatitude, options.destinationLongitude)];
}

function buildIncludePoints(points) {
    var result = [];

    if (!Array.isArray(points)) {
        return result;
    }

    points.forEach(function(point) {
        if (point && locationUtils.isValidCoordinate(point.latitude, point.longitude)) {
            result.push({
                latitude: point.latitude,
                longitude: point.longitude
            });
        }
    });

    return result;
}

function buildWalkingPolyline(points) {
    return {
        points: points,
        color: '#2E7D32DD',
        width: 6,
        borderColor: '#FFFFFFCC',
        borderWidth: 2,
        arrowLine: true
    };
}

module.exports = {
    buildCircles: buildCircles,
    buildIncludePoints: buildIncludePoints,
    buildMarkers: buildMarkers,
    buildWalkingPolyline: buildWalkingPolyline
};
