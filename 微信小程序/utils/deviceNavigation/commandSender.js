var deviceMessageService = require('../deviceMessageService');
var deviceNavigationConstants = require('../constants/deviceNavigation');
var logConfig = require('../constants/log');
var TEST_TURN_POINT_DMZ_VALUES = ['dmz=123', 'dmz=456'];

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

function buildTurnPointMessage(options) {
    var turnPoint = options.turnPoint || {};
    var destination = options.destination || {};
    var turnPointIndex = turnPoint.index || 0;
    var dmzValue = TEST_TURN_POINT_DMZ_VALUES[turnPointIndex] || String(turnPointIndex + 1);

    return {
        messageName: deviceNavigationConstants.NAV_POINT_COMMAND_NAME,
        messageValue: dmzValue,
        meta: {
            seq: (turnPoint.index || 0) + 1,
            instruction: turnPoint.instruction || '',
            destinationLabel: destination.title || '',
            routeId: options.routeId || ''
        }
    };
}

function sendTurnPoint(options) {
    var payload;

    options = options || {};

    if (!options.turnPoint) {
        if (options.fail) {
            options.fail(buildError(deviceNavigationConstants.messages.turnPointUnavailable));
        }

        if (options.complete) {
            options.complete();
        }

        return;
    }

    payload = buildTurnPointMessage(options);

    writeLog('[Verify][Message] nav point request', {
        messageName: payload.messageName,
        messageValue: payload.messageValue,
        meta: payload.meta
    });

    deviceMessageService.sendDeviceMessage(payload.messageName, payload.messageValue, {
        success: function(res) {
            writeLog('[Verify][Message] nav point success', {
                messageName: payload.messageName,
                messageValue: payload.messageValue,
                meta: payload.meta,
                statusCode: res && res.statusCode,
                response: res && res.data
            });

            if (options.success) {
                options.success({
                    response: res,
                    payload: payload
                });
            }
        },
        fail: function(err) {
            writeLog('[Verify][Message] nav point failed', {
                messageName: payload.messageName,
                messageValue: payload.messageValue,
                meta: payload.meta,
                error: err
            });

            if (options.fail) {
                options.fail(buildError((err && err.message) || 'navigation point message failed', {
                    messageName: payload.messageName,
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
    sendTurnPoint: sendTurnPoint
};
