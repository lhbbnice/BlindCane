var deviceShadowService = require('../deviceShadowService');
var coordinateTranslator = require('../coordinateTranslator');
var locationUtils = require('../location');
var deviceNavigationConstants = require('../constants/deviceNavigation');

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

function createDeviceNavigationTracker() {
    var timer = null;
    var running = false;
    var requesting = false;
    var activeOptions = {};

    function stopTimer() {
        if (!timer) {
            return;
        }

        clearInterval(timer);
        timer = null;
    }

    function fetchLocation(options) {
        deviceShadowService.requestDeviceShadow({
            success: function(properties, res) {
                var location = deviceShadowService.mapPropertiesToLocation(properties);

                if (!location.isValid || !locationUtils.isValidCoordinate(location.latitude, location.longitude)) {
                    if (options.fail) {
                        options.fail(buildError('设备位置无效，无法继续自动下发', {
                            response: res
                        }));
                    }
                    return;
                }

                coordinateTranslator.translateWgs84ToTencent({
                    latitude: location.latitude,
                    longitude: location.longitude,
                    success: function(translated) {
                        if (options.success) {
                            options.success({
                                rawLatitude: location.latitude,
                                rawLongitude: location.longitude,
                                addressName: location.addressName,
                                latitude: translated.latitude,
                                longitude: translated.longitude
                            });
                        }
                    },
                    fail: function(err) {
                        if (options.fail) {
                            options.fail(err);
                        }
                    }
                });
            },
            fail: function(err) {
                if (options.fail) {
                    options.fail(err);
                }
            }
        });
    }

    function tick() {
        if (!running || requesting) {
            return;
        }

        requesting = true;

        fetchLocation({
            success: function(location) {
                requesting = false;

                if (running && activeOptions.onLocation) {
                    activeOptions.onLocation(location);
                }
            },
            fail: function(err) {
                requesting = false;

                if (running && activeOptions.onError) {
                    activeOptions.onError(err);
                }
            }
        });
    }

    function start(options) {
        var interval;

        options = options || {};
        activeOptions = options;

        if (running) {
            if (options.success) {
                options.success();
            }
            return;
        }

        running = true;
        interval = options.interval || deviceNavigationConstants.TRACKING_POLLING_INTERVAL;

        tick();
        timer = setInterval(tick, interval);

        if (options.success) {
            options.success();
        }
    }

    function stop() {
        running = false;
        requesting = false;
        activeOptions = {};
        stopTimer();
    }

    function isRunning() {
        return running;
    }

    return {
        isRunning: isRunning,
        start: start,
        stop: stop
    };
}

module.exports = {
    createDeviceNavigationTracker: createDeviceNavigationTracker
};
