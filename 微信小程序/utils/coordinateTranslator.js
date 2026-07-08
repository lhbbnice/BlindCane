var locationUtils = require('./location');
var tencentMapConfig = require('./tencentMapConfig');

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

function getTencentErrorMessage(prefix, res) {
    var status = res && res.data && res.data.status;
    var message = res && res.data && res.data.message;

    if (message) {
        return prefix + '(' + status + '): ' + message;
    }

    return prefix;
}

function translateWgs84ToTencent(options) {
    var latitude;
    var longitude;

    options = options || {};
    latitude = options.latitude;
    longitude = options.longitude;

    if (!locationUtils.isValidCoordinate(latitude, longitude)) {
        if (options.fail) {
            options.fail(buildError('设备坐标格式无效'));
        }

        if (options.complete) {
            options.complete();
        }

        return;
    }

    wx.request({
        url: tencentMapConfig.coordTranslateUrl,
        method: 'GET',
        data: {
            locations: latitude + ',' + longitude,
            type: 1,
            key: tencentMapConfig.key
        },
        success: function(res) {
            var translated = res && res.data && res.data.locations && res.data.locations[0];
            var translatedLatitude = translated && translated.lat;
            var translatedLongitude = translated && translated.lng;

            if (res.data && res.data.status !== 0) {
                if (options.fail) {
                    options.fail(buildError(getTencentErrorMessage('腾讯坐标转换失败', res), {
                        response: res
                    }));
                }
                return;
            }

            if (!locationUtils.isValidCoordinate(translatedLatitude, translatedLongitude)) {
                if (options.fail) {
                    options.fail(buildError('腾讯坐标转换结果无效', {
                        response: res
                    }));
                }
                return;
            }

            if (options.success) {
                options.success({
                    latitude: translatedLatitude,
                    longitude: translatedLongitude,
                    rawResponse: res
                });
            }
        },
        fail: function(err) {
            if (options.fail) {
                options.fail(buildError('请求腾讯坐标转换接口失败', {
                    error: err
                }));
            }
        },
        complete: function(res) {
            if (options.complete) {
                options.complete(res);
            }
        }
    });
}

function translateTencentToWgs84Batch(points, options) {
    var locationsParam;

    options = options || {};

    if (!Array.isArray(points) || !points.length) {
        if (options.success) {
            options.success([]);
        }
        if (options.complete) {
            options.complete();
        }
        return;
    }

    locationsParam = points.map(function(p) {
        return p.latitude + ',' + p.longitude;
    }).join(';');

    wx.request({
        url: tencentMapConfig.coordTranslateUrl,
        method: 'GET',
        data: {
            locations: locationsParam,
            type: 5,
            key: tencentMapConfig.key
        },
        success: function(res) {
            var locations = res && res.data && res.data.locations;

            if (res.data && res.data.status !== 0) {
                if (options.fail) {
                    options.fail(buildError(getTencentErrorMessage('腾讯坐标逆转换失败', res), {
                        response: res
                    }));
                }
                return;
            }

            if (!Array.isArray(locations) || locations.length !== points.length) {
                if (options.fail) {
                    options.fail(buildError('坐标逆转换结果数量不匹配', {
                        response: res
                    }));
                }
                return;
            }

            if (options.success) {
                options.success(locations.map(function(loc) {
                    return {
                        latitude: loc.lat,
                        longitude: loc.lng
                    };
                }));
            }
        },
        fail: function(err) {
            if (options.fail) {
                options.fail(buildError('请求腾讯坐标逆转换接口失败', {
                    error: err
                }));
            }
        },
        complete: function(res) {
            if (options.complete) {
                options.complete(res);
            }
        }
    });
}

module.exports = {
    translateWgs84ToTencent: translateWgs84ToTencent,
    translateTencentToWgs84Batch: translateTencentToWgs84Batch
};
