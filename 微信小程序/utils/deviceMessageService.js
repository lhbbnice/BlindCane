var tokenService = require('./tokenService');
var config = require('./huaweiConfig');
var logConfig = require('./constants/log');

function writeLog(label, payload) {
    if (logConfig.ENABLE_VERBOSE_LOG) {
        console.log(label, payload);
    }
}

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

function sendDeviceMessage(messageName, messageValue, options) {
    var token = tokenService.getStoredToken();
    var requestData;

    options = options || {};
    requestData = {
        message: messageValue,
        payload_format: 'raw'
    };

    if (!token) {
        if (options.fail) {
            options.fail(buildError('missing token, connect device first'));
        }

        if (options.complete) {
            options.complete();
        }

        return;
    }

    wx.request({
        url: config.iot.messageUrl,
        data: requestData,
        method: 'POST',
        header: {
            'content-type': 'application/json',
            'X-Auth-Token': token
        },
        success: function(res) {
            var statusCode = res && res.statusCode;

            writeLog('[Verify][IoT] message response', {
                messageName: messageName,
                message: messageValue,
                statusCode: statusCode,
                response: res && res.data
            });

            if (statusCode >= 200 && statusCode < 300) {
                if (options.success) {
                    options.success(res);
                }
                return;
            }

            if (options.fail) {
                options.fail(buildError('send device message failed', {
                    statusCode: statusCode,
                    response: res && res.data
                }));
            }
        },
        fail: function(err) {
            writeLog('[Verify][IoT] message request failed', {
                messageName: messageName,
                message: messageValue,
                error: err
            });

            if (options.fail) {
                options.fail(buildError('send device message failed', {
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
    sendDeviceMessage: sendDeviceMessage
};
