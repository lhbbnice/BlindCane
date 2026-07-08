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

function isPlainObject(value) {
    return value !== null
        && typeof value === 'object'
        && !Array.isArray(value);
}

function buildCommandParas(commandValue) {
    if (isPlainObject(commandValue)) {
        return commandValue;
    }

    return {
        value: commandValue
    };
}

function sendDeviceCommand(commandName, commandValue, options) {
    var token = tokenService.getStoredToken();
    var payload;

    options = options || {};
    payload = buildCommandParas(commandValue);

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
        url: config.iot.commandUrl,
        data: {
            service_id: config.iot.commandServiceId,
            command_name: commandName,
            paras: payload
        },
        method: 'POST',
        header: {
            'content-type': 'application/json',
            'X-Auth-Token': token
        },
        success: function(res) {
            var statusCode = res && res.statusCode;

            writeLog('[Verify][IoT] command response', {
                commandName: commandName,
                payload: payload,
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
                options.fail(buildError('send device command failed', {
                    statusCode: statusCode,
                    response: res && res.data
                }));
            }
        },
        fail: function(err) {
            writeLog('[Verify][IoT] command request failed', {
                commandName: commandName,
                payload: payload,
                error: err
            });
            if (options.fail) {
                options.fail(buildError('send device command failed', {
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
    sendDeviceCommand: sendDeviceCommand
};
