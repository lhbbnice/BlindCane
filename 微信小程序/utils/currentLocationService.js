var locationUtils = require('./location');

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

function requestCurrentLocation(options) {
    options = options || {};

    wx.getLocation({
        type: 'gcj02',
        isHighAccuracy: true,
        highAccuracyExpireTime: 5000,
        success: function(res) {
            if (!locationUtils.isValidCoordinate(res.latitude, res.longitude)) {
                if (options.fail) {
                    options.fail(buildError('手机当前位置无效', {
                        response: res
                    }));
                }
                return;
            }

            if (options.success) {
                options.success({
                    latitude: res.latitude,
                    longitude: res.longitude,
                    accuracy: res.accuracy,
                    rawResponse: res
                });
            }
        },
        fail: function(err) {
            var message = '获取手机当前位置失败';

            if (err && err.errMsg) {
                if (err.errMsg.indexOf('auth deny') !== -1 || err.errMsg.indexOf('authorize no response') !== -1) {
                    message = '请先授权当前位置';
                } else if (err.errMsg.indexOf('system permission denied') !== -1) {
                    message = '系统定位权限未开启';
                }
            }

            if (options.fail) {
                options.fail(buildError(message, {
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
    requestCurrentLocation: requestCurrentLocation
};
