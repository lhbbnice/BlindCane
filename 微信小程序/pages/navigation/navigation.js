var deviceShadowService = require('../../utils/deviceShadowService');
var locationUtils = require('../../utils/location');
var coordinateTranslator = require('../../utils/coordinateTranslator');
var mapMarkerFactory = require('../../utils/mapMarkerFactory');
var tencentMapService = require('../../utils/tencentMapService');
var campusLocationService = require('../../utils/campusLocationService');
var navigationConstants = require('../../utils/constants/navigation');
var deviceNavigationConstants = require('../../utils/constants/deviceNavigation');
var deviceNavigation = require('../../utils/deviceNavigation/index');
var logConfig = require('../../utils/constants/log');

var MANUAL_COORDINATE = navigationConstants.MANUAL_COORDINATE;
var GUABANG_NAVIGATION_DESTINATION = navigationConstants.GUABANG_NAVIGATION_DESTINATION;
var REFERENCE_BUILDINGS = navigationConstants.REFERENCE_BUILDINGS;
var USE_LIBRARY_ORIGIN = navigationConstants.USE_LIBRARY_LOCATION === true;
var LIBRARY_ORIGIN_ID = navigationConstants.LIBRARY_LOCATION_ID || 108;
var LIBRARY_ORIGIN = findCampusLandmarkById(LIBRARY_ORIGIN_ID) || {
    latitude: 22.675165,
    longitude: 110.192124,
    title: 'library'
};
var DESTINATION_OPTIONS = buildDestinationOptions();
var EMPTY_DESTINATION_LABEL = '请搜索选择终点';
var NAVIGATION_SESSION_INTERVAL = 1000;
var NAVIGATION_SESSION_STEP_METERS = 0.8;

function writeLog(label, payload) {
    if (logConfig.ENABLE_VERBOSE_LOG) {
        console.log(label, payload);
    }
}

function findCampusLandmarkById(id) {
    var landmarks = navigationConstants.CAMPUS_LANDMARKS || [];
    var index;

    for (index = 0; index < landmarks.length; index += 1) {
        if (landmarks[index] && String(landmarks[index].id) === String(id)) {
            return landmarks[index];
        }
    }

    return null;
}

function buildDestinationOptions() {
    return REFERENCE_BUILDINGS.map(function(point) {
        return {
            id: point.id,
            title: point.title,
            latitude: point.latitude,
            longitude: point.longitude
        };
    });
}

function buildRouteIdleState(destinationLabel) {
    return {
        polyline: [],
        hasRoute: false,
        routeBusy: false,
        routeStatus: 'idle',
        routeError: '',
        routeDistance: '',
        routeDuration: '',
        routeInstruction: '',
        turnPointCount: 0,
        nextTurnIndex: 0,
        turnPointProgressText: '',
        nextTurnInstruction: '',
        nextTurnCoordinateText: '',
        sendCommandBusy: false,
        trackingActive: false,
        navigationSessionActive: false,
        navigationSessionStatus: '',
        navigationSessionProgressText: '',
        autoSendStatus: '',
        lastTrackedCoordinateText: '',
        commandStatus: '',
        lastCommandError: '',
        lastSentTurnPoint: '',
        destinationLabel: destinationLabel || EMPTY_DESTINATION_LABEL
    };
}

function calculatePointDistance(fromPoint, toPoint) {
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

function interpolatePoint(fromPoint, toPoint, ratio) {
    var safeRatio = Math.max(0, Math.min(1, ratio));

    return {
        latitude: fromPoint.latitude + (toPoint.latitude - fromPoint.latitude) * safeRatio,
        longitude: fromPoint.longitude + (toPoint.longitude - fromPoint.longitude) * safeRatio
    };
}

function calculateRouteDistance(points) {
    var distance = 0;

    if (!Array.isArray(points) || points.length < 2) {
        return 0;
    }

    points.forEach(function(point, index) {
        var segmentDistance;

        if (index >= points.length - 1) {
            return;
        }

        segmentDistance = calculatePointDistance(point, points[index + 1]);
        distance += isNaN(segmentDistance) ? 0 : segmentDistance;
    });

    return distance;
}

function advanceNavigationSessionState(state, stepMeters) {
    var routePoints = state.routePoints || [];
    var remainingDistance = stepMeters;
    var segmentIndex = state.segmentIndex || 0;
    var currentPoint = state.currentPoint || routePoints[0];
    var nextPoint;
    var segmentDistance;
    var ratio;

    while (remainingDistance > 0 && segmentIndex < routePoints.length - 1) {
        nextPoint = routePoints[segmentIndex + 1];
        segmentDistance = calculatePointDistance(currentPoint, nextPoint);

        if (isNaN(segmentDistance) || segmentDistance <= 0) {
            segmentIndex += 1;
            currentPoint = routePoints[segmentIndex];
            continue;
        }

        if (segmentDistance <= remainingDistance) {
            remainingDistance -= segmentDistance;
            state.traveledDistance += segmentDistance;
            segmentIndex += 1;
            currentPoint = routePoints[segmentIndex];
            continue;
        }

        ratio = remainingDistance / segmentDistance;
        currentPoint = interpolatePoint(currentPoint, nextPoint, ratio);
        state.traveledDistance += remainingDistance;
        remainingDistance = 0;
    }

    state.segmentIndex = segmentIndex;
    state.pointIndex = segmentIndex;
    state.currentPoint = currentPoint;

    return currentPoint;
}

function isNavigationSessionFinished(state) {
    return !!(state && state.segmentIndex >= (state.routePoints || []).length - 1);
}

Page({
    data: {
        latitude: 23.1291,
        longitude: 113.2644,
        deviceLatitude: '',
        deviceLongitude: '',
        rawLatitude: '',
        rawLongitude: '',
        markers: [],
        circles: [],
        polyline: [],
        includePoints: [],
        hasRoute: false,
        routeBusy: false,
        locationSourceLabel: navigationConstants.locationSourceLabels.device,
        originAddressName: '等待定位',
        originAddressDetail: '',
        originAddressStatus: 'idle',
        originAddressError: '',
        presetCoordinateText: navigationConstants.presetCoordinateText,
        locationData: null,
        showTips: false,
        showDetails: false,
        routePanelExpanded: false,
        showCoordinateShortcut: false,
        translateStatus: 'idle',
        translateError: '',
        routeStatus: 'idle',
        routeError: '',
        routeDistance: '',
        routeDuration: '',
        routeInstruction: '',
        lastUpdateTime: '',
        mapError: '',
        referenceDistances: [],
        markerTapTitleMap: {},
        destinationOptions: DESTINATION_OPTIONS,
        selectedDestinationId: '',
        selectedDestination: null,
        destinationLabel: EMPTY_DESTINATION_LABEL,
        destinationKeyword: '',
        destinationSearchResults: [],
        destinationSearchStatus: 'idle',
        destinationSearchError: '',
        destinationSearchBusy: false,
        suggestionResults: [],
        turnPointCount: 0,
        nextTurnIndex: 0,
        turnPointProgressText: '',
        nextTurnInstruction: '',
        nextTurnCoordinateText: '',
        sendCommandBusy: false,
        trackingActive: false,
        navigationSessionActive: false,
        navigationSessionStatus: '',
        navigationSessionProgressText: '',
        autoSendStatus: '',
        lastTrackedCoordinateText: '',
        commandStatus: '',
        lastCommandError: '',
        lastSentTurnPoint: '',
        canSendTurnPoint: false,
        canStartTracking: false
    },

    onLoad: function() {
        this.deviceNavigationManager = deviceNavigation.createDeviceNavigationManager();
        this.navigationSessionTimer = null;
        this.navigationSessionState = null;
        this.suggestionTimer = null;
        this.applyInitialLocation('on-load');
    },

    onShow: function() {
        if (this.data.hasRoute || this.data.trackingActive || this.data.navigationSessionActive) {
            return;
        }
        this.applyInitialLocation('on-show');
    },

    onUnload: function() {
        this.stopRouteNavigationSession({
            silent: true
        });
        if (this.deviceNavigationManager) {
            this.deviceNavigationManager.destroy();
            this.deviceNavigationManager = null;
        }
    },

    buildMapMarkers: function(deviceLatitude, deviceLongitude, routeDestination, originType) {
        return mapMarkerFactory.buildMarkers({
            destinationLatitude: deviceLatitude,
            destinationLongitude: deviceLongitude,
            originType: originType || 'device',
            routeDestination: routeDestination,
            referencePoints: REFERENCE_BUILDINGS
        });
    },

    buildMapCircles: function(deviceLatitude, deviceLongitude, originType) {
        return mapMarkerFactory.buildCircles({
            destinationLatitude: deviceLatitude,
            destinationLongitude: deviceLongitude,
            originType: originType || 'device'
        });
    },

    buildBaseIncludePoints: function(deviceLatitude, deviceLongitude, extraPoints) {
        extraPoints = Array.isArray(extraPoints) ? extraPoints : [];

        return mapMarkerFactory.buildIncludePoints([{
            latitude: deviceLatitude,
            longitude: deviceLongitude
        }].concat(extraPoints).concat(REFERENCE_BUILDINGS));
    },

    buildRouteIncludePoints: function(routePoints) {
        return mapMarkerFactory.buildIncludePoints((routePoints || []).concat(REFERENCE_BUILDINGS));
    },

    buildReferenceDistances: function(deviceLatitude, deviceLongitude) {
        return REFERENCE_BUILDINGS.map(function(point) {
            var offset = locationUtils.calculateCoordinateOffset(
                deviceLatitude,
                deviceLongitude,
                point.latitude,
                point.longitude
            );
            var eastWestText = (offset.eastWest >= 0 ? 'east' : 'west') + locationUtils.formatMeters(Math.abs(offset.eastWest));
            var northSouthText = (offset.northSouth >= 0 ? 'north' : 'south') + locationUtils.formatMeters(Math.abs(offset.northSouth));

            return {
                id: point.id,
                title: point.title,
                distanceText: locationUtils.formatMeters(offset.distance),
                offsetText: eastWestText + ' / ' + northSouthText
            };
        });
    },

    buildMarkerTapTitleMap: function(locationLabel) {
        var result = {
            1: locationLabel === MANUAL_COORDINATE.label ? 'location coordinate' : 'device location'
        };

        REFERENCE_BUILDINGS.forEach(function(point) {
            result[point.id] = point.title;
        });

        return result;
    },

    buildTurnPointCoordinateText: function(turnPoint) {
        var latitude;
        var longitude;

        if (!turnPoint) {
            return '';
        }

        latitude = turnPoint.wgs84Latitude !== undefined && turnPoint.wgs84Latitude !== null
            ? turnPoint.wgs84Latitude
            : turnPoint.rawLatitude !== undefined && turnPoint.rawLatitude !== null
                ? turnPoint.rawLatitude
                : turnPoint.latitude;
        longitude = turnPoint.wgs84Longitude !== undefined && turnPoint.wgs84Longitude !== null
            ? turnPoint.wgs84Longitude
            : turnPoint.rawLongitude !== undefined && turnPoint.rawLongitude !== null
                ? turnPoint.rawLongitude
                : turnPoint.longitude;

        return longitude + ',' + latitude;
    },

    requestOriginAddress: function(latitude, longitude, fallbackLabel) {
        var that = this;
        var requestId;
        var coordinateKey;
        var hasFallbackAddress;

        if (!locationUtils.isValidCoordinate(latitude, longitude)) {
            return;
        }

        hasFallbackAddress = !!fallbackLabel;
        coordinateKey = latitude + ',' + longitude;

        if (this.originAddressPendingCoordinateKey === coordinateKey) {
            if (hasFallbackAddress && this.data.originAddressName !== fallbackLabel) {
                this.updateTurnPointAvailability({
                    originAddressName: fallbackLabel,
                    originAddressDetail: '',
                    originAddressStatus: 'success',
                    originAddressError: '',
                    locationSourceLabel: fallbackLabel,
                    markerTapTitleMap: this.buildMarkerTapTitleMap(fallbackLabel)
                });
            }
            return;
        }

        if (this.originAddressCoordinateKey === coordinateKey && this.originAddressResolvedName) {
            if (this.data.originAddressStatus !== 'success' || this.data.originAddressName !== this.originAddressResolvedName) {
                this.updateTurnPointAvailability({
                    originAddressName: this.originAddressResolvedName,
                    originAddressDetail: this.originAddressResolvedDetail || '',
                    originAddressStatus: 'success',
                    originAddressError: '',
                    locationSourceLabel: this.originAddressResolvedName,
                    markerTapTitleMap: this.buildMarkerTapTitleMap(this.originAddressResolvedName)
                });
            }
            return;
        }

        this.originAddressRequestSeq = (this.originAddressRequestSeq || 0) + 1;
        requestId = this.originAddressRequestSeq;
        this.originAddressRequestId = requestId;
        this.originAddressPendingCoordinateKey = coordinateKey;

        this.updateTurnPointAvailability({
            originAddressName: hasFallbackAddress ? fallbackLabel : '地址解析中',
            originAddressDetail: '',
            originAddressStatus: hasFallbackAddress ? 'success' : 'loading',
            originAddressError: ''
        });

        tencentMapService.requestReverseGeocoder({
            latitude: latitude,
            longitude: longitude,
            success: function(result) {
                var displayAddress = campusLocationService.buildDisplayAddress({
                    latitude: latitude,
                    longitude: longitude,
                    title: result.title || result.address || fallbackLabel || navigationConstants.locationSourceLabels.device,
                    detail: result.detail || result.address || '',
                    address: result.address || ''
                });
                var addressName = displayAddress.title || result.title || result.address || fallbackLabel || navigationConstants.locationSourceLabels.device;
                var addressDetail = displayAddress.detail || result.detail || result.address || '';

                if (that.originAddressRequestId !== requestId) {
                    return;
                }

                that.originAddressCoordinateKey = coordinateKey;
                that.originAddressResolvedName = addressName;
                that.originAddressResolvedDetail = addressDetail;
                that.originAddressPendingCoordinateKey = '';
                that.updateTurnPointAvailability({
                    originAddressName: addressName,
                    originAddressDetail: addressDetail,
                    originAddressStatus: 'success',
                    originAddressError: '',
                    locationSourceLabel: addressName,
                    markerTapTitleMap: that.buildMarkerTapTitleMap(addressName)
                });
            },
            fail: function(err) {
                if (that.originAddressRequestId !== requestId) {
                    return;
                }

                that.originAddressPendingCoordinateKey = '';
                that.updateTurnPointAvailability({
                    originAddressName: hasFallbackAddress ? fallbackLabel : '地址解析失败',
                    originAddressDetail: '',
                    originAddressStatus: hasFallbackAddress ? 'success' : 'fail',
                    originAddressError: err.message,
                    locationSourceLabel: fallbackLabel || navigationConstants.locationSourceLabels.device,
                    markerTapTitleMap: that.buildMarkerTapTitleMap(fallbackLabel || navigationConstants.locationSourceLabels.device)
                });
            },
            complete: function() {
                if (that.originAddressRequestId === requestId) {
                    that.originAddressPendingCoordinateKey = '';
                }
            }
        });
    },

    getSelectedDestination: function() {
        var selectedDestinationId = this.data.selectedDestinationId;
        var destinationOptions = this.data.destinationOptions || [];
        var selectedDestination = destinationOptions.filter(function(item) {
            return String(item.id) === String(selectedDestinationId);
        })[0];

        return this.data.selectedDestination || selectedDestination || null;
    },

    updateTurnPointAvailability: function(nextData) {
        var data = nextData || {};
        var hasRoute = data.hasRoute !== undefined ? data.hasRoute : this.data.hasRoute;
        var sendCommandBusy = data.sendCommandBusy !== undefined ? data.sendCommandBusy : this.data.sendCommandBusy;
        var turnPointCount = data.turnPointCount !== undefined ? data.turnPointCount : this.data.turnPointCount;
        var nextTurnIndex = data.nextTurnIndex !== undefined ? data.nextTurnIndex : this.data.nextTurnIndex;
        var routeBusy = data.routeBusy !== undefined ? data.routeBusy : this.data.routeBusy;
        var trackingActive = data.trackingActive !== undefined ? data.trackingActive : this.data.trackingActive;
        var navigationSessionActive = data.navigationSessionActive !== undefined ? data.navigationSessionActive : this.data.navigationSessionActive;

        data.canSendTurnPoint = !!(hasRoute && turnPointCount > 0 && nextTurnIndex < turnPointCount && !sendCommandBusy && !trackingActive && !navigationSessionActive);
        data.canStartTracking = !!(trackingActive || navigationSessionActive || (hasRoute && turnPointCount > 0 && !sendCommandBusy && !routeBusy));
        this.setData(data);
    },

    resetRouteState: function(extraData) {
        var destination = this.getSelectedDestination();
        var nextData = buildRouteIdleState(destination ? destination.title : this.data.destinationLabel);
        var key;

        this.currentRouteSessionPayload = null;
        extraData = extraData || {};

        for (key in extraData) {
            if (Object.prototype.hasOwnProperty.call(extraData, key)) {
                nextData[key] = extraData[key];
            }
        }

        this.updateTurnPointAvailability(nextData);
    },

    applyInitialLocation: function(source) {
        if (USE_LIBRARY_ORIGIN) {
            this.applyLibraryOrigin(source);
            return;
        }

        this.getLocationFromDevice(source);
    },

    applyLibraryOrigin: function(source) {
        var origin = LIBRARY_ORIGIN;
        var latitude = origin && origin.latitude;
        var longitude = origin && origin.longitude;
        var label = origin && origin.title ? origin.title : 'library';

        source = source || 'unknown';

        if (!locationUtils.isValidCoordinate(latitude, longitude)) {
            this.getLocationFromDevice(source);
            return;
        }

        if (this.deviceNavigationManager) {
            this.deviceNavigationManager.clearRoute();
        }

        this.resetRouteState({
            locationData: {
                lati: latitude,
                longi: longitude,
                source: 'library-origin'
            },
            rawLatitude: '',
            rawLongitude: '',
            deviceLatitude: latitude,
            deviceLongitude: longitude,
            latitude: latitude,
            longitude: longitude,
            markers: this.buildMapMarkers(latitude, longitude, this.getSelectedDestination()),
            circles: this.buildMapCircles(latitude, longitude),
            includePoints: this.buildBaseIncludePoints(latitude, longitude, [this.getSelectedDestination()]),
            translateStatus: 'success',
            translateError: '',
            locationSourceLabel: label,
            originAddressName: label,
            originAddressDetail: '',
            originAddressStatus: 'success',
            originAddressError: '',
            lastUpdateTime: locationUtils.formatTime(new Date()),
            referenceDistances: this.buildReferenceDistances(latitude, longitude),
            markerTapTitleMap: this.buildMarkerTapTitleMap(label)
        });

        this.requestOriginAddress(latitude, longitude, label);

        writeLog('[Verify][Navigation] library origin loaded', {
            source: source,
            latitude: latitude,
            longitude: longitude,
            label: label
        });
    },

    buildLibraryRouteOrigin: function() {
        var origin = LIBRARY_ORIGIN;

        if (!USE_LIBRARY_ORIGIN
            || !origin
            || !locationUtils.isValidCoordinate(origin.latitude, origin.longitude)) {
            return null;
        }

        return {
            latitude: origin.latitude,
            longitude: origin.longitude,
            label: origin.title || 'library',
            type: 'device'
        };
    },

    getLocationFromDevice: function(source) {
        var that = this;

        source = source || 'unknown';

        deviceShadowService.requestDeviceShadow({
            success: function(properties, res) {
                var location = deviceShadowService.mapPropertiesToLocation(properties);

                if (!location.isValid || !locationUtils.isValidCoordinate(location.latitude, location.longitude)) {
                    writeLog('[Verify][Navigation] location invalid', {
                        source: source,
                        statusCode: res && res.statusCode,
                        lati: location.lati,
                        longi: location.longi
                    });
                    wx.showToast({
                        title: 'device location unavailable',
                        icon: 'none',
                        duration: 1500
                    });
                    return;
                }

                that.setData({
                    locationData: {
                        lati: location.lati,
                        longi: location.longi
                    }
                });

                that.applyRawCoordinate({
                    source: source,
                    latitude: location.latitude,
                    longitude: location.longitude,
                    addressName: location.addressName,
                    label: navigationConstants.locationSourceLabels.device,
                    statusCode: res && res.statusCode,
                    successToastTitle: 'device location updated',
                    keepRoute: that.data.hasRoute && source === 'user-refresh-keep'
                });
            },
            fail: function(err) {
                writeLog('[Verify][Navigation] location update failed', {
                    source: source,
                    error: err
                });
                wx.showToast({
                    title: err.message,
                    icon: 'none',
                    duration: 1500
                });
            }
        });
    },

    applyRawCoordinate: function(options) {
        var that = this;
        var latitude;
        var longitude;
        var source;
        var label;
        var addressName;

        options = options || {};
        latitude = options.latitude;
        longitude = options.longitude;
        source = options.source || 'unknown';
        addressName = options.addressName || '';
        label = addressName || options.label || navigationConstants.locationSourceLabels.device;

        if (this.deviceNavigationManager && !options.keepRoute) {
            this.deviceNavigationManager.clearRoute();
        }

        this.updateTurnPointAvailability({
            rawLatitude: latitude,
            rawLongitude: longitude,
            translateStatus: 'loading',
            translateError: '',
            routeBusy: false,
            locationSourceLabel: label,
            originAddressName: addressName || '地址解析中',
            originAddressDetail: '',
            originAddressStatus: addressName ? 'success' : 'loading',
            originAddressError: '',
            sendCommandBusy: options.keepRoute ? this.data.sendCommandBusy : false,
            trackingActive: options.keepRoute ? this.data.trackingActive : false,
            autoSendStatus: options.keepRoute ? this.data.autoSendStatus : '',
            lastTrackedCoordinateText: options.keepRoute ? this.data.lastTrackedCoordinateText : '',
            commandStatus: options.keepRoute ? this.data.commandStatus : '',
            lastCommandError: options.keepRoute ? this.data.lastCommandError : '',
            lastSentTurnPoint: options.keepRoute ? this.data.lastSentTurnPoint : ''
        });

        coordinateTranslator.translateWgs84ToTencent({
            latitude: latitude,
            longitude: longitude,
            success: function(translated) {
                if (options.keepRoute) {
                    that.updateTurnPointAvailability({
                        deviceLatitude: translated.latitude,
                        deviceLongitude: translated.longitude,
                        latitude: translated.latitude,
                        longitude: translated.longitude,
                        markers: that.buildMapMarkers(translated.latitude, translated.longitude, that.getSelectedDestination()),
                        circles: that.buildMapCircles(translated.latitude, translated.longitude),
                        translateStatus: 'success',
                        translateError: '',
                        originAddressName: addressName || '地址解析中',
                        originAddressDetail: '',
                        originAddressStatus: addressName ? 'success' : 'loading',
                        originAddressError: '',
                        lastUpdateTime: locationUtils.formatTime(new Date()),
                        referenceDistances: that.buildReferenceDistances(translated.latitude, translated.longitude),
                        markerTapTitleMap: that.buildMarkerTapTitleMap(label)
                    });
                } else {
                    that.resetRouteState({
                        deviceLatitude: translated.latitude,
                        deviceLongitude: translated.longitude,
                        latitude: translated.latitude,
                        longitude: translated.longitude,
                        markers: that.buildMapMarkers(translated.latitude, translated.longitude, that.getSelectedDestination()),
                        circles: that.buildMapCircles(translated.latitude, translated.longitude),
                        includePoints: that.buildBaseIncludePoints(translated.latitude, translated.longitude, [that.getSelectedDestination()]),
                        translateStatus: 'success',
                        translateError: '',
                        originAddressName: addressName || '地址解析中',
                        originAddressDetail: '',
                        originAddressStatus: addressName ? 'success' : 'loading',
                        originAddressError: '',
                        lastUpdateTime: locationUtils.formatTime(new Date()),
                        referenceDistances: that.buildReferenceDistances(translated.latitude, translated.longitude),
                        markerTapTitleMap: that.buildMarkerTapTitleMap(label)
                    });
                }

                that.requestOriginAddress(translated.latitude, translated.longitude, label);

                writeLog('[Verify][Navigation] location translated', {
                    source: source,
                    label: label,
                    statusCode: options.statusCode,
                    rawLatitude: latitude,
                    rawLongitude: longitude,
                    mapLatitude: translated.latitude,
                    mapLongitude: translated.longitude,
                    markerCount: 1
                });

                wx.showToast({
                    title: options.successToastTitle || 'device location updated',
                    icon: 'success',
                    duration: 1500
                });
            },
            fail: function(err) {
                var fallbackMessage = (err && err.message ? err.message : '腾讯地图坐标转换失败')
                    + '，已使用原始 GPS 坐标显示';
                var fallbackLabel = addressName || label || navigationConstants.locationSourceLabels.device;
                var fallbackData = {
                    deviceLatitude: latitude,
                    deviceLongitude: longitude,
                    latitude: latitude,
                    longitude: longitude,
                    markers: that.buildMapMarkers(latitude, longitude, that.getSelectedDestination()),
                    circles: that.buildMapCircles(latitude, longitude),
                    translateStatus: 'fallback',
                    translateError: fallbackMessage,
                    originAddressName: fallbackLabel,
                    originAddressDetail: '',
                    originAddressStatus: addressName ? 'success' : 'fail',
                    originAddressError: addressName ? '' : fallbackMessage,
                    lastUpdateTime: locationUtils.formatTime(new Date()),
                    referenceDistances: that.buildReferenceDistances(latitude, longitude),
                    markerTapTitleMap: that.buildMarkerTapTitleMap(fallbackLabel)
                };

                if (options.keepRoute) {
                    that.updateTurnPointAvailability(fallbackData);
                } else {
                    fallbackData.includePoints = that.buildBaseIncludePoints(latitude, longitude, [that.getSelectedDestination()]);
                    that.resetRouteState(fallbackData);
                }

                writeLog('[Verify][Navigation] translate failed', {
                    source: source,
                    label: label,
                    rawLatitude: latitude,
                    rawLongitude: longitude,
                    error: err
                });

                wx.showToast({
                    title: '已使用原始 GPS 坐标',
                    icon: 'none',
                    duration: 2000
                });
            }
        });
    },

    usePresetCoordinate: function() {
        this.applyRawCoordinate({
            source: 'preset-coordinate',
            latitude: MANUAL_COORDINATE.latitude,
            longitude: MANUAL_COORDINATE.longitude,
            label: MANUAL_COORDINATE.label,
            successToastTitle: '定位坐标已加载'
        });
    },

    startGuabangRoute: function() {
        var that = this;
        var destination = GUABANG_NAVIGATION_DESTINATION;
        var origin = {
            latitude: LIBRARY_ORIGIN.latitude,
            longitude: LIBRARY_ORIGIN.longitude,
            label: LIBRARY_ORIGIN.title + '（起点）',
            type: 'device'
        };

        if (this.data.routeBusy || this.data.sendCommandBusy || this.data.navigationSessionActive) {
            return;
        }

        if (!destination || !locationUtils.isValidCoordinate(destination.latitude, destination.longitude)) {
            wx.showToast({
                title: '终点坐标无效',
                icon: 'none',
                duration: 1500
            });
            return;
        }

        this.stopRouteNavigationSession({ silent: true });

        this.applySelectedDestination(destination, {
            autoPlan: false,
            destinationKeyword: destination.title,
            destinationSearchResults: [{
                id: destination.id,
                title: destination.title,
                address: destination.address,
                latitude: destination.latitude,
                longitude: destination.longitude,
                source: 'navigation-route'
            }],
            destinationSearchError: '',
            destinationSearchStatus: 'success',
            destinationSearchBusy: false
        });

        this.requestWalkingRouteFromOrigin(origin, destination, {
            autoTracking: false,
            onRouteReady: function(payload) {
                that.startRouteNavigationSession(payload.result, origin, destination);
            }
        });
    },

    startSelectedRoute: function() {
        var that = this;
        var destination = this.getSelectedDestination();

        if (this.data.routeBusy || this.data.sendCommandBusy || this.data.navigationSessionActive) {
            return;
        }

        if (!destination || !locationUtils.isValidCoordinate(destination.latitude, destination.longitude)) {
            wx.showToast({
                title: '请先搜索并选择终点',
                icon: 'none',
                duration: 1500
            });
            return;
        }

        this.stopRouteNavigationSession({ silent: true });

        this.resolveRouteOrigin({
            success: function(origin) {
                var fixedOrigin = {
                    latitude: origin.latitude,
                    longitude: origin.longitude,
                    label: (origin.label || navigationConstants.locationSourceLabels.device) + '（起点）',
                    type: origin.type || 'device'
                };

                that.requestWalkingRouteFromOrigin(fixedOrigin, destination, {
                    autoTracking: false,
                    onRouteReady: function(payload) {
                        that.startRouteNavigationSession(payload.result, fixedOrigin, destination);
                    }
                });
            },
            fail: function(err) {
                wx.showToast({
                    title: err.message,
                    icon: 'none',
                    duration: 1800
                });
            }
        });
    },

    refreshLocation: function() {
        if (USE_LIBRARY_ORIGIN) {
            this.applyLibraryOrigin(this.data.hasRoute ? 'user-refresh-keep' : 'user-refresh');
            return;
        }

        this.getLocationFromDevice(this.data.hasRoute ? 'user-refresh-keep' : 'user-refresh');
    },

    onDestinationKeywordInput: function(e) {
        var keyword = e && e.detail ? e.detail.value : '';
        var that = this;

        this.setData({ destinationKeyword: keyword });

        if (this.suggestionTimer) {
            clearTimeout(this.suggestionTimer);
            this.suggestionTimer = null;
        }

        if (!keyword || !keyword.replace(/^\s+|\s+$/g, '')) {
            this.setData({ suggestionResults: [] });
            return;
        }

        this.suggestionTimer = setTimeout(function() {
            that.fetchSuggestions(keyword);
        }, 400);
    },

    fetchSuggestions: function(keyword) {
        var that = this;
        var latitude = this.data.deviceLatitude;
        var longitude = this.data.deviceLongitude;

        tencentMapService.requestPlaceSuggestion({
            keyword: keyword,
            latitude: latitude,
            longitude: longitude,
            success: function(result) {
                if (that.data.destinationKeyword !== keyword) {
                    return;
                }
                that.setData({ suggestionResults: result.results || [] });
            },
            fail: function() {
                that.setData({ suggestionResults: [] });
            }
        });
    },

    selectSuggestion: function(e) {
        var index = e && e.currentTarget && e.currentTarget.dataset
            ? Number(e.currentTarget.dataset.index) : -1;
        var selected = this.data.suggestionResults[index];

        if (!selected) {
            return;
        }

        this.setData({ suggestionResults: [] });
        this.applySelectedDestination(selected, {
            autoPlan: true,
            destinationKeyword: selected.title,
            destinationSearchResults: [selected],
            destinationSearchError: ''
        });
    },

    searchDestination: function() {
        var that = this;
        var keyword = String(this.data.destinationKeyword || '').replace(/^\s+|\s+$/g, '');

        if (!keyword) {
            wx.showToast({
                title: '请输入终点关键词',
                icon: 'none',
                duration: 1500
            });
            return;
        }

        this.resolveRouteOrigin({
            success: function(origin) {
                that.setData({
                    destinationSearchBusy: true,
                    destinationSearchStatus: 'loading',
                    destinationSearchError: ''
                });

                tencentMapService.requestPlaceSearch({
                    keyword: keyword,
                    latitude: origin.latitude,
                    longitude: origin.longitude,
                    radius: 5000,
                    success: function(result) {
                        var results = result.results || [];

                        if (!results.length) {
                            that.setData({
                                destinationSearchResults: [],
                                destinationSearchStatus: 'success',
                                destinationSearchBusy: false,
                                destinationSearchError: '没有找到相关终点'
                            });
                            return;
                        }

                        that.applySelectedDestination(results[0], {
                            origin: origin,
                            autoPlan: true,
                            destinationSearchStatus: 'success',
                            destinationSearchBusy: false,
                            destinationSearchResults: results,
                            destinationSearchError: ''
                        });
                    },
                    fail: function(err) {
                        that.setData({
                            destinationSearchStatus: 'fail',
                            destinationSearchBusy: false,
                            destinationSearchError: err.message
                        });

                        wx.showToast({
                            title: err.message,
                            icon: 'none',
                            duration: 2000
                        });
                    }
                });
            },
            fail: function(err) {
                wx.showToast({
                    title: err.message,
                    icon: 'none',
                    duration: 2000
                });
            }
        });
    },

    applySelectedDestination: function(selectedDestination, options) {
        var that = this;
        var origin;
        var nextData;

        if (!selectedDestination) {
            return;
        }

        options = options || {};
        origin = options.origin;

        this.stopRouteNavigationSession({
            silent: true
        });

        if (this.deviceNavigationManager) {
            this.deviceNavigationManager.clearRoute();
        }

        nextData = {
            selectedDestinationId: selectedDestination.id,
            selectedDestination: selectedDestination,
            destinationLabel: selectedDestination.title,
            destinationSearchResults: options.destinationSearchResults || [],
            destinationSearchError: options.destinationSearchError || '',
            markers: this.buildMapMarkers(
                this.data.deviceLatitude || this.data.latitude,
                this.data.deviceLongitude || this.data.longitude,
                selectedDestination
            ),
            circles: this.buildMapCircles(
                this.data.deviceLatitude || this.data.latitude,
                this.data.deviceLongitude || this.data.longitude
            ),
            includePoints: this.buildBaseIncludePoints(
                this.data.deviceLatitude || this.data.latitude,
                this.data.deviceLongitude || this.data.longitude,
                [selectedDestination]
            )
        };

        if (options.destinationKeyword !== undefined) {
            nextData.destinationKeyword = options.destinationKeyword;
        }

        if (options.destinationSearchStatus !== undefined) {
            nextData.destinationSearchStatus = options.destinationSearchStatus;
        }

        if (options.destinationSearchBusy !== undefined) {
            nextData.destinationSearchBusy = options.destinationSearchBusy;
        }

        this.resetRouteState(nextData);

        if (!options.autoPlan) {
            return;
        }

        if (origin && locationUtils.isValidCoordinate(origin.latitude, origin.longitude)) {
            this.requestWalkingRouteFromOrigin(origin, selectedDestination);
            return;
        }

        this.resolveRouteOrigin({
            success: function(resolvedOrigin) {
                that.requestWalkingRouteFromOrigin(resolvedOrigin, selectedDestination);
            },
            fail: function(err) {
                wx.showToast({
                    title: err.message,
                    icon: 'none',
                    duration: 1500
                });
            }
        });
    },

    selectDestination: function(e) {
        var destinationId = e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.id : '';
        var selectedDestination;

        if (!destinationId || destinationId === this.data.selectedDestinationId) {
            return;
        }

        selectedDestination = (this.data.destinationOptions || []).filter(function(item) {
            return String(item.id) === String(destinationId);
        })[0];

        if (!selectedDestination) {
            return;
        }

        this.applySelectedDestination(selectedDestination, {
            autoPlan: true,
            destinationSearchResults: [],
            destinationSearchError: ''
        });
    },

    selectSearchDestination: function(e) {
        var index = e && e.currentTarget && e.currentTarget.dataset ? Number(e.currentTarget.dataset.index) : -1;
        var selectedDestination = this.data.destinationSearchResults[index];

        if (!selectedDestination) {
            return;
        }

        this.applySelectedDestination(selectedDestination, {
            autoPlan: true,
            destinationKeyword: selectedDestination.title,
            destinationSearchResults: this.data.destinationSearchResults,
            destinationSearchError: ''
        });
    },

    expandRoutePanel: function() {
        if (this.data.routePanelExpanded) {
            return;
        }

        this.setData({
            routePanelExpanded: true
        });
    },

    collapseRoutePanel: function() {
        var nextData = {};

        if (this.data.routePanelExpanded) {
            nextData.routePanelExpanded = false;
        }

        if (this.data.showDetails) {
            nextData.showDetails = false;
        }

        if (nextData.routePanelExpanded === undefined && nextData.showDetails === undefined) {
            return;
        }

        if (wx.hideKeyboard) {
            wx.hideKeyboard();
        }

        this.setData(nextData);
    },

    toggleDetails: function() {
        this.setData({
            showDetails: !this.data.showDetails,
            routePanelExpanded: true
        });
    },

    toggleDeviceRoute: function() {
        if (this.data.routeBusy || this.data.sendCommandBusy) {
            return;
        }

        if (this.data.hasRoute) {
            this.clearWalkingRoute();
            return;
        }

        this.planDeviceRoute();
    },

    resolveRouteOrigin: function(options) {
        var latitude;
        var longitude;
        var libraryOrigin;

        options = options || {};

        libraryOrigin = this.buildLibraryRouteOrigin();
        if (libraryOrigin) {
            if (options.success) {
                options.success(libraryOrigin);
            }
            return;
        }

        latitude = this.data.deviceLatitude;
        longitude = this.data.deviceLongitude;

        if (locationUtils.isValidCoordinate(latitude, longitude)) {
            if (options.success) {
                options.success({
                    latitude: latitude,
                    longitude: longitude,
                    label: this.data.originAddressStatus === 'success' ? this.data.originAddressName : navigationConstants.locationSourceLabels.device,
                    type: 'device'
                });
            }
            return;
        }

        if (options.fail) {
            options.fail({
                message: '请先刷新设备位置'
            });
        }
    },

    planDeviceRoute: function() {
        var that = this;
        var destination = this.getSelectedDestination();

        if (!destination) {
            wx.showToast({
                title: deviceNavigationConstants.messages.destinationUnavailable,
                icon: 'none',
                duration: 1500
            });
            return;
        }

        this.resolveRouteOrigin({
            success: function(origin) {
                that.requestWalkingRouteFromOrigin(origin, destination);
            },
            fail: function(err) {
                wx.showToast({
                    title: err.message,
                    icon: 'none',
                    duration: 1500
                });
            }
        });
    },

    requestWalkingRouteFromOrigin: function(origin, destination, options) {
        var that = this;
        var fromLatitude = origin.latitude;
        var fromLongitude = origin.longitude;

        options = options || {};

        this.updateTurnPointAvailability({
            routeBusy: true,
            routeStatus: 'loading',
            routeError: '',
            routeDistance: '',
            routeDuration: '',
            routeInstruction: '',
            sendCommandBusy: false,
            trackingActive: false,
            autoSendStatus: '',
            lastTrackedCoordinateText: '',
            commandStatus: '',
            lastCommandError: '',
            lastSentTurnPoint: ''
        });

        this.deviceNavigationManager.planRoute({
            fromLatitude: fromLatitude,
            fromLongitude: fromLongitude,
            destination: destination,
            success: function(result) {
                var route = result.route;
                var nextTurnPoint = result.nextTurnPoint;
                var firstStep = route.steps && route.steps[0];

                that.currentRouteSessionPayload = {
                    origin: origin,
                    destination: destination,
                    result: result
                };

                that.updateTurnPointAvailability({
                    deviceLatitude: fromLatitude,
                    deviceLongitude: fromLongitude,
                    latitude: fromLatitude,
                    longitude: fromLongitude,
                    markers: that.buildMapMarkers(fromLatitude, fromLongitude, destination, origin.type),
                    circles: that.buildMapCircles(fromLatitude, fromLongitude, origin.type),
                    polyline: [mapMarkerFactory.buildWalkingPolyline(result.points)],
                    includePoints: that.buildRouteIncludePoints(result.points),
                    hasRoute: true,
                    routeBusy: false,
                    routeStatus: 'success',
                    routeError: '',
                    routeDistance: locationUtils.formatDistance(route.distance),
                    routeDuration: locationUtils.formatDuration(route.duration),
                    routeInstruction: firstStep ? firstStep.instruction : '',
                    destinationLabel: result.destination.title,
                    turnPointCount: result.turnPoints.length,
                    nextTurnIndex: 0,
                    turnPointProgressText: '0 / ' + result.turnPoints.length,
                    nextTurnInstruction: nextTurnPoint ? nextTurnPoint.instruction : 'no turn point on current route',
                    nextTurnCoordinateText: that.buildTurnPointCoordinateText(nextTurnPoint),
                    trackingActive: false,
                    autoSendStatus: result.turnPoints.length > 0 ? 'ready for auto send' : 'no turn point on current route',
                    lastTrackedCoordinateText: '',
                    commandStatus: result.turnPoints.length > 0 ? 'ready to send' : 'no turn point on current route',
                    lastCommandError: '',
                    lastSentTurnPoint: '',
                    originAddressName: origin.label || navigationConstants.locationSourceLabels.device,
                    originAddressDetail: '',
                    originAddressStatus: 'success',
                    originAddressError: '',
                    locationSourceLabel: origin.label || navigationConstants.locationSourceLabels.device,
                    markerTapTitleMap: that.buildMarkerTapTitleMap(origin.label || navigationConstants.locationSourceLabels.device),
                    lastUpdateTime: locationUtils.formatTime(new Date()),
                    referenceDistances: that.buildReferenceDistances(fromLatitude, fromLongitude),
                    mapError: ''
                });

                that.requestOriginAddress(
                    fromLatitude,
                    fromLongitude,
                    origin.label || navigationConstants.locationSourceLabels.device
                );

                writeLog('[Verify][Navigation] device route updated', {
                    fromLatitude: fromLatitude,
                    fromLongitude: fromLongitude,
                    fromType: origin.type,
                    toLatitude: destination.latitude,
                    toLongitude: destination.longitude,
                    pointCount: result.points.length,
                    turnPointCount: result.turnPoints.length,
                    distance: route.distance,
                    duration: route.duration
                });

                if (options.onRouteReady) {
                    options.onRouteReady({
                        origin: origin,
                        destination: destination,
                        result: result
                    });
                }

                if (options.autoTracking === false) {
                    return;
                }

                if (result.turnPoints.length > 0) {
                    if (USE_LIBRARY_ORIGIN) {
                        that.startRouteNavigationSession(result, origin, destination);
                        return;
                    }

                    that.startAutoTracking();
                    return;
                }

                wx.showToast({
                    title: '路线已就绪',
                    icon: 'success',
                    duration: 1500
                });
            },
            fail: function(err) {
                that.resetRouteState({
                    routeStatus: 'fail',
                    routeError: err.message,
                    markers: that.buildMapMarkers(fromLatitude, fromLongitude, destination, origin.type),
                    circles: that.buildMapCircles(fromLatitude, fromLongitude, origin.type),
                    includePoints: that.buildBaseIncludePoints(fromLatitude, fromLongitude, [destination])
                });

                writeLog('[Verify][Navigation] device route failed', {
                    fromLatitude: fromLatitude,
                    fromLongitude: fromLongitude,
                    destination: destination,
                    error: err
                });

                wx.showToast({
                    title: err.message,
                    icon: 'none',
                    duration: 2000
                });
            }
        });
    },

    sendNextTurnPoint: function() {
        var that = this;

        if (!this.data.canSendTurnPoint || this.data.sendCommandBusy) {
            wx.showToast({
                title: deviceNavigationConstants.messages.turnPointUnavailable,
                icon: 'none',
                duration: 1500
            });
            return;
        }

        this.updateTurnPointAvailability({
            sendCommandBusy: true,
            commandStatus: 'sending',
            lastCommandError: ''
        });

        this.deviceNavigationManager.sendNextTurnPoint({
            success: function(result) {
                var nextTurnPoint = result.nextTurnPoint;

                that.updateTurnPointAvailability({
                    sendCommandBusy: false,
                    commandStatus: result.finished
                        ? 'all turn points sent'
                        : 'sent ' + result.sentCount + '/' + result.totalTurnPoints,
                    lastCommandError: '',
                    lastSentTurnPoint: result.turnPoint.instruction + ' ' + that.buildTurnPointCoordinateText(result.turnPoint),
                    nextTurnIndex: result.sentCount,
                    turnPointProgressText: result.sentCount + ' / ' + result.totalTurnPoints,
                    nextTurnInstruction: nextTurnPoint ? nextTurnPoint.instruction : 'all turn points sent',
                    nextTurnCoordinateText: that.buildTurnPointCoordinateText(nextTurnPoint)
                });

                writeLog('[Verify][Navigation] turn point sent', {
                    turnPoint: result.turnPoint,
                    nextTurnPoint: nextTurnPoint,
                    sentCount: result.sentCount,
                    totalTurnPoints: result.totalTurnPoints
                });

                wx.showToast({
                    title: deviceNavigationConstants.messages.turnPointSent,
                    icon: 'success',
                    duration: 1500
                });
            },
            fail: function(err) {
                that.updateTurnPointAvailability({
                    sendCommandBusy: false,
                    commandStatus: 'send failed',
                    lastCommandError: err.message
                });

                writeLog('[Verify][Navigation] turn point send failed', err);

                wx.showToast({
                    title: err.message,
                    icon: 'none',
                    duration: 2000
                });
            }
        });
    },

    toggleAutoTracking: function() {
        if (this.data.navigationSessionActive) {
            this.stopRouteNavigationSession({
                statusText: '导航已停止'
            });
            return;
        }

        if (this.data.trackingActive) {
            this.stopAutoTracking();
            return;
        }

        this.startAutoTracking();
    },

    startRouteNavigationSession: function(routeResult, origin, destination) {
        var routePoints = routeResult && Array.isArray(routeResult.points) ? routeResult.points : [];

        if (routePoints.length < 2) {
            this.updateTurnPointAvailability({
                navigationSessionActive: false,
                trackingActive: false,
                autoSendStatus: '',
                navigationSessionStatus: '',
                routeStatus: 'fail',
                routeError: '导航路线点位不足，无法开始导航'
            });
            return;
        }

        this.stopRouteNavigationSession({
            silent: true
        });

        this.navigationSessionState = {
            routePoints: routePoints,
            currentPoint: routePoints[0],
            segmentIndex: 0,
            pointIndex: 0,
            totalDistance: calculateRouteDistance(routePoints),
            traveledDistance: 0,
            sending: false,
            origin: origin,
            destination: destination
        };

        this.updateTurnPointAvailability({
            navigationSessionActive: true,
            trackingActive: true,
            autoSendStatus: '导航准备开始',
            navigationSessionStatus: '起点已锁定，正在前往挂榜食府',
            navigationSessionProgressText: '0m / ' + locationUtils.formatMeters(calculateRouteDistance(routePoints)),
            commandStatus: routeResult.turnPoints && routeResult.turnPoints.length
                ? '等待到达第一个拐点'
                : '当前路线没有可下发拐点',
            lastCommandError: '',
            sendCommandBusy: false,
            routePanelExpanded: true
        });

        this.updateNavigationSessionLocation(routePoints[0]);
        this.runRouteNavigationSessionTick();
        this.navigationSessionTimer = setInterval(this.runRouteNavigationSessionTick.bind(this), NAVIGATION_SESSION_INTERVAL);

        wx.showToast({
            title: '导航已开始',
            icon: 'success',
            duration: 1500
        });
    },

    clearNavigationSessionTimer: function() {
        if (!this.navigationSessionTimer) {
            return;
        }

        clearInterval(this.navigationSessionTimer);
        this.navigationSessionTimer = null;
    },

    stopRouteNavigationSession: function(options) {
        options = options || {};
        this.clearNavigationSessionTimer();
        this.navigationSessionState = null;

        if (options.silent) {
            return;
        }

        this.updateTurnPointAvailability({
            navigationSessionActive: false,
            trackingActive: false,
            sendCommandBusy: false,
            autoSendStatus: options.statusText || '导航已停止',
            navigationSessionStatus: options.statusText || '导航已停止'
        });
    },

    runRouteNavigationSessionTick: function() {
        var state = this.navigationSessionState;
        var routePoints;
        var currentPoint;

        if (!state) {
            return;
        }

        routePoints = state.routePoints || [];

        if (!routePoints.length) {
            this.stopRouteNavigationSession({
                statusText: '路线为空'
            });
            return;
        }

        currentPoint = advanceNavigationSessionState(state, NAVIGATION_SESSION_STEP_METERS);

        this.updateNavigationSessionLocation(currentPoint);
        this.trySendNavigationTurnPoint(currentPoint);

        if (isNavigationSessionFinished(state)) {
            this.finishRouteNavigationSession();
        }
    },

    updateNavigationSessionLocation: function(currentPoint) {
        var state = this.navigationSessionState;
        var routePoints = state && state.routePoints ? state.routePoints : [];
        var pointIndex = state ? state.segmentIndex : 0;
        var destination = state ? state.destination : this.getSelectedDestination();
        var remainingRoutePoints = [currentPoint].concat(routePoints.slice(pointIndex + 1));
        var progressText = state && state.totalDistance
            ? locationUtils.formatMeters(Math.min(state.traveledDistance, state.totalDistance))
                + ' / ' + locationUtils.formatMeters(state.totalDistance)
            : (pointIndex + 1) + ' / ' + routePoints.length;

        if (!locationUtils.isValidCoordinate(currentPoint.latitude, currentPoint.longitude)) {
            return;
        }

        this.updateTurnPointAvailability({
            deviceLatitude: currentPoint.latitude,
            deviceLongitude: currentPoint.longitude,
            latitude: currentPoint.latitude,
            longitude: currentPoint.longitude,
            markers: this.buildMapMarkers(currentPoint.latitude, currentPoint.longitude, destination, 'device'),
            circles: this.buildMapCircles(currentPoint.latitude, currentPoint.longitude, 'device'),
            polyline: remainingRoutePoints.length >= 2
                ? [mapMarkerFactory.buildWalkingPolyline(remainingRoutePoints)]
                : [],
            locationSourceLabel: '导航中',
            originAddressName: '导航中',
            originAddressDetail: '起点：当前位置',
            originAddressStatus: 'success',
            originAddressError: '',
            markerTapTitleMap: this.buildMarkerTapTitleMap('导航中'),
            lastUpdateTime: locationUtils.formatTime(new Date()),
            lastTrackedCoordinateText: this.buildTurnPointCoordinateText(currentPoint),
            navigationSessionProgressText: progressText,
            navigationSessionStatus: '导航中：' + progressText,
            referenceDistances: this.buildReferenceDistances(currentPoint.latitude, currentPoint.longitude)
        });
    },

    trySendNavigationTurnPoint: function(currentPoint) {
        var that = this;
        var state = this.navigationSessionState;
        var navigationState;
        var nextTurnPoint;
        var offset;
        var hasPassedTurnPoint;

        if (!state || state.sending || !this.deviceNavigationManager) {
            return;
        }

        navigationState = this.deviceNavigationManager.getState();
        nextTurnPoint = navigationState.nextTurnPoint;

        if (!nextTurnPoint) {
            return;
        }

        offset = locationUtils.calculateCoordinateOffset(
            currentPoint.latitude,
            currentPoint.longitude,
            nextTurnPoint.latitude,
            nextTurnPoint.longitude
        );
        hasPassedTurnPoint = typeof nextTurnPoint.routeIndex === 'number'
            && state.segmentIndex >= nextTurnPoint.routeIndex;

        if (!hasPassedTurnPoint
            && (isNaN(offset.distance) || offset.distance > deviceNavigationConstants.TURN_POINT_PRE_SEND_THRESHOLD)) {
            this.updateTurnPointAvailability({
                autoSendStatus: '导航中 / 距离预下发 ' + Math.max(0, Math.round(offset.distance - deviceNavigationConstants.TURN_POINT_PRE_SEND_THRESHOLD)) + 'm'
            });
            return;
        }

        state.sending = true;
        this.updateTurnPointAvailability({
            sendCommandBusy: true,
            autoSendStatus: hasPassedTurnPoint
                ? '已越过拐点，立即补发'
                : '距离拐点 ' + Math.round(offset.distance) + 'm，提前下发',
            commandStatus: hasPassedTurnPoint ? '越过拐点补发' : '提前下发拐点',
            lastCommandError: ''
        });

        this.deviceNavigationManager.sendNextTurnPoint({
            success: function(result) {
                var nextPoint = result.nextTurnPoint;

                if (!that.navigationSessionState) {
                    return;
                }

                that.navigationSessionState.sending = false;
                that.updateTurnPointAvailability({
                    sendCommandBusy: false,
                    autoSendStatus: result.finished
                        ? '拐点已全部下发，继续前往终点'
                        : '已下发 ' + result.sentCount + '/' + result.totalTurnPoints,
                    commandStatus: result.finished
                        ? '所有拐点已自动下发'
                        : '已下发 ' + result.sentCount + '/' + result.totalTurnPoints,
                    lastCommandError: '',
                    lastSentTurnPoint: result.turnPoint.instruction + ' ' + that.buildTurnPointCoordinateText(result.turnPoint),
                    nextTurnIndex: result.sentCount,
                    turnPointProgressText: result.sentCount + ' / ' + result.totalTurnPoints,
                    nextTurnInstruction: nextPoint ? nextPoint.instruction : '所有拐点已下发',
                    nextTurnCoordinateText: that.buildTurnPointCoordinateText(nextPoint)
                });
            },
            fail: function(err) {
                that.clearNavigationSessionTimer();
                that.navigationSessionState = null;
                that.updateTurnPointAvailability({
                    navigationSessionActive: false,
                    trackingActive: false,
                    sendCommandBusy: false,
                    autoSendStatus: '下发失败',
                    navigationSessionStatus: '下发失败',
                    commandStatus: 'send failed',
                    lastCommandError: err.message
                });

                wx.showToast({
                    title: err.message,
                    icon: 'none',
                    duration: 2000
                });
            }
        });
    },

    finishRouteNavigationSession: function() {
        this.clearNavigationSessionTimer();
        this.navigationSessionState = null;
        this.updateTurnPointAvailability({
            navigationSessionActive: false,
            trackingActive: false,
            sendCommandBusy: false,
            polyline: [],
            autoSendStatus: '导航完成',
            navigationSessionStatus: '已到达挂榜食府，导航完成',
            commandStatus: this.data.commandStatus || '路线已完成',
            nextTurnInstruction: this.data.nextTurnInstruction || '路线已完成'
        });

        wx.showToast({
            title: '导航路线完成',
            icon: 'success',
            duration: 1500
        });
    },

    startAutoTracking: function() {
        var that = this;
        var routeSessionPayload = this.currentRouteSessionPayload;

        if (USE_LIBRARY_ORIGIN) {
            if (routeSessionPayload && routeSessionPayload.result) {
                this.startRouteNavigationSession(
                    routeSessionPayload.result,
                    routeSessionPayload.origin,
                    routeSessionPayload.destination
                );
                return;
            }

            wx.showToast({
                title: '请先规划路线',
                icon: 'none',
                duration: 1500
            });
            return;
        }

        this.deviceNavigationManager.startTracking({
            success: function() {
                that.updateTurnPointAvailability({
                    trackingActive: true,
                    autoSendStatus: 'tracking',
                    lastCommandError: ''
                });

                wx.showToast({
                    title: deviceNavigationConstants.messages.trackingStarted,
                    icon: 'success',
                    duration: 1500
                });
            },
            fail: function(err) {
                wx.showToast({
                    title: err.message,
                    icon: 'none',
                    duration: 1500
                });
            },
            onLocationUpdate: function(result) {
                var autoSendStatus = 'tracking';
                var addressName = result.currentLocation.addressName || '';

                if (!isNaN(result.distanceToNextTurn)) {
                    autoSendStatus = autoSendStatus + ' / next turn ' + Math.round(result.distanceToNextTurn) + 'm';
                }

                that.updateTurnPointAvailability({
                    trackingActive: true,
                    autoSendStatus: autoSendStatus,
                    lastTrackedCoordinateText: that.buildTurnPointCoordinateText(result.currentLocation)
                });
                that.updateTurnPointAvailability({
                    autoSendStatus: autoSendStatus,
                    deviceLatitude: result.currentLocation.latitude,
                    deviceLongitude: result.currentLocation.longitude,
                    latitude: result.currentLocation.latitude,
                    longitude: result.currentLocation.longitude,
                    markers: that.buildMapMarkers(
                        result.currentLocation.latitude,
                        result.currentLocation.longitude,
                        that.getSelectedDestination(),
                        'device'
                    ),
                    circles: that.buildMapCircles(
                        result.currentLocation.latitude,
                        result.currentLocation.longitude,
                        'device'
                    ),
                    polyline: result.remainingRoutePoints && result.remainingRoutePoints.length >= 2
                        ? [mapMarkerFactory.buildWalkingPolyline(result.remainingRoutePoints)]
                        : that.data.polyline,
                    originAddressName: addressName || '地址解析中',
                    originAddressDetail: '',
                    originAddressStatus: addressName ? 'success' : 'loading',
                    originAddressError: '',
                    locationSourceLabel: addressName || navigationConstants.locationSourceLabels.device,
                    markerTapTitleMap: that.buildMarkerTapTitleMap(addressName || navigationConstants.locationSourceLabels.device),
                    lastUpdateTime: locationUtils.formatTime(new Date()),
                    referenceDistances: that.buildReferenceDistances(
                        result.currentLocation.latitude,
                        result.currentLocation.longitude
                    )
                });
                that.requestOriginAddress(
                    result.currentLocation.latitude,
                    result.currentLocation.longitude,
                    addressName || navigationConstants.locationSourceLabels.device
                );

                writeLog('[Verify][Navigation] tracking update', {
                    currentLocation: result.currentLocation,
                    nextTurnPoint: result.nextTurnPoint,
                    distanceToNextTurn: result.distanceToNextTurn,
                    reached: result.reached
                });
            },
            onTurnPointSent: function(result) {
                var nextTurnPoint = result.nextTurnPoint;

                that.updateTurnPointAvailability({
                    trackingActive: !result.finished,
                    autoSendStatus: result.finished ? 'auto send complete' : 'tracking',
                    sendCommandBusy: false,
                    commandStatus: result.finished
                        ? 'all turn points auto sent'
                        : 'auto sent ' + result.sentCount + '/' + result.totalTurnPoints,
                    lastCommandError: '',
                    lastSentTurnPoint: result.turnPoint.instruction + ' ' + that.buildTurnPointCoordinateText(result.turnPoint),
                    nextTurnIndex: result.sentCount,
                    turnPointProgressText: result.sentCount + ' / ' + result.totalTurnPoints,
                    nextTurnInstruction: nextTurnPoint ? nextTurnPoint.instruction : 'all turn points sent',
                    nextTurnCoordinateText: that.buildTurnPointCoordinateText(nextTurnPoint)
                });
            },
            onTrackingError: function(err) {
                that.updateTurnPointAvailability({
                    trackingActive: true,
                    autoSendStatus: 'tracking error, waiting retry',
                    lastCommandError: err.message
                });
            },
            onFinish: function(result) {
                that.updateTurnPointAvailability({
                    trackingActive: false,
                    autoSendStatus: 'auto send complete',
                    commandStatus: 'all turn points auto sent',
                    nextTurnIndex: result.sentCount,
                    turnPointProgressText: result.sentCount + ' / ' + result.totalTurnPoints,
                    nextTurnInstruction: 'all turn points sent',
                    nextTurnCoordinateText: ''
                });
            }
        });
    },

    stopAutoTracking: function() {
        this.deviceNavigationManager.stopTracking({
            success: function() {}
        });

        this.updateTurnPointAvailability({
            trackingActive: false,
            autoSendStatus: 'tracking stopped'
        });

        wx.showToast({
            title: deviceNavigationConstants.messages.trackingStopped,
            icon: 'none',
            duration: 1500
        });
    },

    clearWalkingRoute: function() {
        this.stopRouteNavigationSession({
            silent: true
        });

        if (this.deviceNavigationManager) {
            this.deviceNavigationManager.clearRoute();
        }

        this.resetRouteState({});
        this.getLocationFromDevice('end-navigation');
    },

    onMarkerTap: function(e) {
        var markerId = e && e.detail ? e.detail.markerId : '';

        writeLog('marker tapped', markerId);
        wx.showToast({
            title: this.data.markerTapTitleMap[markerId] || 'map marker',
            icon: 'none',
            duration: 1500
        });
    },

    onMapError: function(e) {
        var detail = e && e.detail ? e.detail : {};
        var message = 'map component load failed';

        if (detail.errCode !== undefined) {
            message = message + '(' + detail.errCode + ')';
        }

        writeLog('[Verify][Navigation] map error', detail);

        this.setData({
            mapError: message
        });
    }
});
