var locationUtils = require('./location');
var navigationConstants = require('./constants/navigation');

function pickLandmarks() {
    return navigationConstants.CAMPUS_LANDMARKS || [];
}

function isDuplicateText(result, text) {
    return !text || result.indexOf(text) !== -1 || result.some(function(item) {
        return item.indexOf(text) !== -1 || text.indexOf(item) !== -1;
    });
}

function joinUniqueText(parts) {
    var result = [];

    parts.forEach(function(part) {
        if (!isDuplicateText(result, part)) {
            result.push(part);
        }
    });

    return result.join(' · ');
}

function findNearestLandmark(latitude, longitude, options) {
    var landmarks = pickLandmarks();
    var distanceLimit;
    var nearest = null;
    var index;
    var landmark;
    var offset;

    options = options || {};
    distanceLimit = options.distanceLimit || navigationConstants.NEARBY_LANDMARK_DISTANCE_LIMIT || 200;

    if (!locationUtils.isValidCoordinate(latitude, longitude)) {
        return null;
    }

    for (index = 0; index < landmarks.length; index += 1) {
        landmark = landmarks[index];

        if (!landmark || !locationUtils.isValidCoordinate(landmark.latitude, landmark.longitude)) {
            continue;
        }

        offset = locationUtils.calculateCoordinateOffset(
            latitude,
            longitude,
            landmark.latitude,
            landmark.longitude
        );

        if (isNaN(offset.distance) || offset.distance > distanceLimit) {
            continue;
        }

        if (!nearest || offset.distance < nearest.distance) {
            nearest = {
                id: landmark.id,
                title: landmark.title,
                latitude: landmark.latitude,
                longitude: landmark.longitude,
                distance: offset.distance,
                distanceText: locationUtils.formatMeters(offset.distance)
            };
        }
    }

    return nearest;
}

function buildNearbyTitle(nearestLandmark) {
    if (!nearestLandmark || !nearestLandmark.title) {
        return '';
    }

    return nearestLandmark.title + '附近';
}

function buildNearbyDetail(nearestLandmark, addressDetail, addressTitle) {
    var nearbyText;

    if (!nearestLandmark || !nearestLandmark.title) {
        return addressDetail || addressTitle || '';
    }

    nearbyText = buildNearbyTitle(nearestLandmark);

    if (nearestLandmark.distanceText) {
        nearbyText = nearbyText + '（约' + nearestLandmark.distanceText + '）';
    }

    return joinUniqueText([
        nearbyText,
        addressDetail,
        addressTitle
    ]);
}

function buildDisplayAddress(options) {
    var nearestLandmark;
    var addressTitle;
    var addressDetail;

    options = options || {};
    addressTitle = options.title || options.address || '';
    addressDetail = options.detail || options.address || '';
    nearestLandmark = findNearestLandmark(options.latitude, options.longitude, {
        distanceLimit: options.distanceLimit
    });

    if (!nearestLandmark) {
        return {
            title: addressTitle,
            detail: addressDetail,
            nearestLandmark: null
        };
    }

    return {
        title: buildNearbyTitle(nearestLandmark),
        detail: buildNearbyDetail(nearestLandmark, addressDetail, addressTitle),
        nearestLandmark: nearestLandmark
    };
}

module.exports = {
    buildDisplayAddress: buildDisplayAddress,
    findNearestLandmark: findNearestLandmark
};
