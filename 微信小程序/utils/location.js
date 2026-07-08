function isValidCoordinate(latitude, longitude) {
    return typeof latitude === 'number'
        && typeof longitude === 'number'
        && !isNaN(latitude)
        && !isNaN(longitude)
        && latitude >= -90
        && latitude <= 90
        && longitude >= -180
        && longitude <= 180;
}

function padZero(value) {
    return value < 10 ? '0' + value : '' + value;
}

function formatTime(date) {
    var year = date.getFullYear();
    var month = padZero(date.getMonth() + 1);
    var day = padZero(date.getDate());
    var hour = padZero(date.getHours());
    var minute = padZero(date.getMinutes());
    var second = padZero(date.getSeconds());

    return year + '-' + month + '-' + day + ' ' + hour + ':' + minute + ':' + second;
}

function formatDistance(distance) {
    if (typeof distance !== 'number' || isNaN(distance) || distance < 0) {
        return '';
    }

    if (distance >= 1000) {
        return (distance / 1000).toFixed(2) + ' km';
    }

    return Math.round(distance) + ' m';
}

function formatDuration(duration) {
    var totalMinutes;
    var hour;
    var minute;

    if (typeof duration !== 'number' || isNaN(duration) || duration < 0) {
        return '';
    }

    totalMinutes = Math.max(1, Math.round(duration));
    hour = Math.floor(totalMinutes / 60);
    minute = totalMinutes % 60;

    if (hour > 0 && minute > 0) {
        return hour + '小时' + minute + '分钟';
    }

    if (hour > 0) {
        return hour + '小时';
    }

    return totalMinutes + '分钟';
}

function calculateCoordinateOffset(fromLatitude, fromLongitude, toLatitude, toLongitude) {
    var earthRadius = 6378137;
    var averageLatitude;
    var eastWest;
    var northSouth;

    if (!isValidCoordinate(fromLatitude, fromLongitude) || !isValidCoordinate(toLatitude, toLongitude)) {
        return {
            eastWest: NaN,
            northSouth: NaN,
            distance: NaN
        };
    }

    averageLatitude = ((fromLatitude + toLatitude) / 2) * Math.PI / 180;
    eastWest = (toLongitude - fromLongitude) * Math.PI / 180 * earthRadius * Math.cos(averageLatitude);
    northSouth = (toLatitude - fromLatitude) * Math.PI / 180 * earthRadius;

    return {
        eastWest: eastWest,
        northSouth: northSouth,
        distance: Math.sqrt(eastWest * eastWest + northSouth * northSouth)
    };
}

function findNearestPointIndex(points, latitude, longitude) {
    var minDistance = Infinity;
    var minIndex = -1;
    var index;
    var offset;

    if (!Array.isArray(points) || !points.length || !isValidCoordinate(latitude, longitude)) {
        return -1;
    }

    for (index = 0; index < points.length; index += 1) {
        if (!points[index] || !isValidCoordinate(points[index].latitude, points[index].longitude)) {
            continue;
        }

        offset = calculateCoordinateOffset(latitude, longitude, points[index].latitude, points[index].longitude);

        if (!isNaN(offset.distance) && offset.distance < minDistance) {
            minDistance = offset.distance;
            minIndex = index;
        }
    }

    return minIndex;
}

function formatMeters(distance) {
    if (typeof distance !== 'number' || isNaN(distance)) {
        return '';
    }

    return Math.round(distance) + 'm';
}

module.exports = {
    calculateCoordinateOffset: calculateCoordinateOffset,
    findNearestPointIndex: findNearestPointIndex,
    formatDistance: formatDistance,
    formatDuration: formatDuration,
    formatMeters: formatMeters,
    formatTime: formatTime,
    isValidCoordinate: isValidCoordinate
};
