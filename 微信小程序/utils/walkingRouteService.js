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

function decodePolyline(polyline) {
    var decoded;
    var points = [];
    var index;

    if (!Array.isArray(polyline) || polyline.length < 2) {
        return points;
    }

    decoded = polyline.slice();

    for (index = 2; index < decoded.length; index += 1) {
        decoded[index] = Number(decoded[index - 2]) + Number(decoded[index]) / 1000000;
    }

    for (index = 0; index < decoded.length; index += 2) {
        if (locationUtils.isValidCoordinate(decoded[index], decoded[index + 1])) {
            points.push({
                latitude: decoded[index],
                longitude: decoded[index + 1]
            });
        }
    }

    return points;
}

function requestWalkingRoute(options) {
    var fromLatitude;
    var fromLongitude;
    var toLatitude;
    var toLongitude;

    options = options || {};
    fromLatitude = options.fromLatitude;
    fromLongitude = options.fromLongitude;
    toLatitude = options.toLatitude;
    toLongitude = options.toLongitude;

    if (!locationUtils.isValidCoordinate(fromLatitude, fromLongitude)
        || !locationUtils.isValidCoordinate(toLatitude, toLongitude)) {
        if (options.fail) {
            options.fail(buildError('步行导航坐标无效'));
        }

        if (options.complete) {
            options.complete();
        }

        return;
    }

    wx.request({
        url: tencentMapConfig.walkingRouteUrl,
        method: 'GET',
        data: {
            from: fromLatitude + ',' + fromLongitude,
            to: toLatitude + ',' + toLongitude,
            key: tencentMapConfig.key
        },
        success: function(res) {
            var result = res && res.data && res.data.result;
            var route = result && result.routes && result.routes[0];
            var points;

            if (res.data && res.data.status !== 0) {
                if (options.fail) {
                    options.fail(buildError(getTencentErrorMessage('腾讯步行导航失败', res), {
                        response: res
                    }));
                }
                return;
            }

            if (!route || !Array.isArray(route.polyline)) {
                if (options.fail) {
                    options.fail(buildError('腾讯步行导航结果为空', {
                        response: res
                    }));
                }
                return;
            }

            points = decodePolyline(route.polyline);

            if (points.length < 2) {
                if (options.fail) {
                    options.fail(buildError('步行路线点位不足', {
                        response: res
                    }));
                }
                return;
            }

            if (options.success) {
                options.success({
                    route: route,
                    points: points,
                    rawResponse: res
                });
            }
        },
        fail: function(err) {
            if (options.fail) {
                options.fail(buildError('请求腾讯步行导航接口失败', {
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
    requestWalkingRoute: requestWalkingRoute
};
