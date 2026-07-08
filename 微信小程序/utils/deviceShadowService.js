var tokenService = require('./tokenService');
var config = require('./huaweiConfig');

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

function normalizeValue(value) {
    if (value === undefined || value === null) {
        return '';
    }

    return value;
}

function normalizeText(value) {
    if (value === undefined || value === null || typeof value === 'object') {
        return '';
    }

    return String(value).replace(/^\s+|\s+$/g, '');
}

function pickAddressValue(properties) {
    var preferredKeys = [
        'Address',
        'address',
        'Addr',
        'addr',
        'LocationName',
        'locationName',
        'Location',
        'location',
        'Place',
        'place',
        'Position',
        'position',
        '地址',
        '位置'
    ];
    var key;
    var value;
    var index;

    properties = properties || {};

    for (index = 0; index < preferredKeys.length; index += 1) {
        key = preferredKeys[index];
        value = normalizeText(properties[key]);

        if (value) {
            return value;
        }
    }

    for (key in properties) {
        if (Object.prototype.hasOwnProperty.call(properties, key)
            && /addr|address|place|locationname|position|地址|位置/i.test(key)) {
            value = normalizeText(properties[key]);

            if (value) {
                return value;
            }
        }
    }

    return '';
}

function requestDeviceShadow(options) {
    var token = tokenService.getStoredToken();

    options = options || {};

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
        url: config.iot.shadowUrl,
        data: '',
        method: 'GET',
        header: {
            'content-type': 'application/json',
            'X-Auth-Token': token
        },
        success: function(res) {
            var shadow = res && res.data && res.data.shadow && res.data.shadow[0];
            var properties = shadow && shadow.reported ? shadow.reported.properties : null;

            if (!properties) {
                if (options.fail) {
                    options.fail(buildError('device shadow is empty', {
                        response: res
                    }));
                }
                return;
            }

            if (options.success) {
                options.success(properties, res);
            }
        },
        fail: function(err) {
            if (options.fail) {
                options.fail(buildError('request device shadow failed', {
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

function mapPropertiesToStatus(properties) {
    properties = properties || {};

    return {
        temp: normalizeValue(properties.temp),
        humi: normalizeValue(properties.hump),
        heart: normalizeValue(properties.Heart),
        oxyg: normalizeValue(properties.oxyg),
        lati: normalizeValue(properties.Lati),
        longi: normalizeValue(properties.Longi),
        fall: normalizeValue(properties.fall),
        alarm: normalizeValue(properties.alarm)
    };
}

function mapPropertiesToLocation(properties) {
    var lati;
    var longi;
    var latitude;
    var longitude;

    properties = properties || {};
    lati = normalizeValue(properties.Lati);
    longi = normalizeValue(properties.Longi);
    latitude = parseFloat(lati);
    longitude = parseFloat(longi);

    return {
        lati: lati,
        longi: longi,
        addressName: pickAddressValue(properties),
        latitude: latitude,
        longitude: longitude,
        isValid: !isNaN(latitude) && !isNaN(longitude)
    };
}

module.exports = {
    requestDeviceShadow: requestDeviceShadow,
    mapPropertiesToStatus: mapPropertiesToStatus,
    mapPropertiesToLocation: mapPropertiesToLocation
};
