var tokenService = require('../utils/tokenService');
var deviceShadowService = require('../utils/deviceShadowService');
var deviceCommandService = require('../utils/deviceCommandService');
var locationUtils = require('../utils/location');
var coordinateTranslator = require('../utils/coordinateTranslator');
var tencentMapService = require('../utils/tencentMapService');
var campusLocationService = require('../utils/campusLocationService');
var monitorConstants = require('../utils/constants/monitor');
var navigationConstants = require('../utils/constants/navigation');
var logConfig = require('../utils/constants/log');

var USE_LIBRARY_DEVICE_LOCATION = navigationConstants.USE_LIBRARY_LOCATION === true;
var LIBRARY_DEVICE_LOCATION_ID = navigationConstants.LIBRARY_LOCATION_ID || 108;
var LIBRARY_DEVICE_LOCATION = findCampusLandmarkById(LIBRARY_DEVICE_LOCATION_ID) || {
    latitude: 22.675165,
    longitude: 110.192124,
    title: 'library'
};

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

function buildCoordinateKey(latitude, longitude) {
    return latitude.toFixed(6) + ',' + longitude.toFixed(6);
}

function buildWeatherCoordinateKey(latitude, longitude) {
    return latitude.toFixed(2) + ',' + longitude.toFixed(2);
}

function buildCoordinateText(latitude, longitude) {
    if (!locationUtils.isValidCoordinate(latitude, longitude)) {
        return '';
    }

    return latitude.toFixed(6) + ', ' + longitude.toFixed(6);
}

var WEATHER_REFRESH_INTERVAL = 10 * 60 * 1000;
var WEATHER_REQUEST_DELAY = 1200;
var WEATHER_HOURS_LIMIT = 24;
var WEATHER_CACHE_KEY = 'monitor_weather_cache_v1';

function pickFirst(list) {
    return Array.isArray(list) && list.length ? list[0] : {};
}

function normalizeDisplayValue(value, fallback) {
    if (value === undefined || value === null || value === '') {
        return fallback || '--';
    }

    return String(value);
}

function normalizeTemperature(value) {
    var text = normalizeDisplayValue(value);

    return text === '--' ? text : text + '℃';
}

function normalizePercent(value) {
    var text = normalizeDisplayValue(value);

    return text === '--' ? text : text + '%';
}

function buildWindText(info) {
    var direction;
    var power;

    info = info || {};
    direction = info.wind_direction || '';
    power = info.wind_power_v2 || info.wind_power || '';

    return (direction + ' ' + power).replace(/^\s+|\s+$/g, '') || '--';
}

function formatHourText(hour) {
    var text = normalizeDisplayValue(hour);
    var parts;
    var timeText;

    if (text === '--') {
        return text;
    }

    parts = text.split(' ');
    timeText = parts.length > 1 ? parts[1] : parts[0];

    return timeText.slice(0, 5) || text;
}

function buildAirQualityLevel(aqi) {
    var value = parseInt(aqi, 10);

    if (isNaN(value)) {
        return '--';
    }

    if (value <= 50) {
        return '优';
    }

    if (value <= 100) {
        return '良';
    }

    if (value <= 150) {
        return '轻度污染';
    }

    if (value <= 200) {
        return '中度污染';
    }

    if (value <= 300) {
        return '重度污染';
    }

    return '严重污染';
}

function normalizeAir(air) {
    if (!air) {
        return null;
    }

    return {
        aqiText: normalizeDisplayValue(air.aqi),
        levelText: buildAirQualityLevel(air.aqi),
        pm25Text: normalizeDisplayValue(air.pm25),
        pm10Text: normalizeDisplayValue(air.pm10)
    };
}

function normalizeAlarms(alarms) {
    alarms = Array.isArray(alarms) ? alarms : [];

    return alarms.map(function(alarm, index) {
        return {
            id: 'alarm_' + index,
            title: alarm.title || alarm.type_name || '天气预警',
            level: alarm.level_name || '',
            content: alarm.pub_content || ''
        };
    });
}

function normalizeIndexes(indexes) {
    var result = [];

    indexes = Array.isArray(indexes) ? indexes : [];
    indexes.forEach(function(group, groupIndex) {
        var ids = Array.isArray(group.ids) ? group.ids : [];

        if (!ids.length && group.name) {
            ids = [group];
        }

        ids.forEach(function(item, index) {
            if (result.length >= 6) {
                return;
            }

            result.push({
                id: 'index_' + groupIndex + '_' + index,
                name: item.name || '生活指数',
                level: item.level || '--',
                desc: item.desc || ''
            });
        });
    });

    return result;
}

function normalizeHours(forecastHours) {
    var hourGroup = pickFirst(forecastHours);
    var infos = Array.isArray(hourGroup.infos) ? hourGroup.infos : [];

    return infos.slice(0, WEATHER_HOURS_LIMIT).map(function(item, index) {
        var info = item.info || {};

        return {
            id: 'hour_' + index,
            timeText: formatHourText(item.hour),
            weather: info.weather || '--',
            temperatureText: normalizeTemperature(info.temperature),
            windText: buildWindText(info)
        };
    });
}

function buildWeatherPlaceholderCurrent() {
    return {
        weather: '--',
        temperatureText: '--',
        windText: '--'
    };
}

function buildWeatherPlaceholderAir() {
    return {
        aqiText: '--',
        levelText: '--',
        pm25Text: '--',
        pm10Text: '--'
    };
}

function buildWeatherPlaceholderHours() {
    return [0, 1, 2, 3, 4].map(function(index) {
        return {
            id: 'hour_placeholder_' + index,
            timeText: '--:--',
            weather: '--',
            temperatureText: '--',
            windText: '--'
        };
    });
}

function buildWeatherPlaceholderAlert() {
    return {
        title: '暂无天气预警',
        level: '',
        content: '--'
    };
}

function buildWeatherPlaceholderState(statusText) {
    return {
        hasWeatherData: false,
        weatherLoading: false,
        weatherStatusText: statusText || '等待设备坐标',
        weatherError: '',
        weatherLocationName: '',
        weatherCoordinateText: '',
        weatherUpdateTime: '',
        weatherCurrent: buildWeatherPlaceholderCurrent(),
        weatherAir: buildWeatherPlaceholderAir(),
        weatherAlarms: [],
        weatherAlertSummary: buildWeatherPlaceholderAlert(),
        weatherIndexes: [],
        weatherHours: buildWeatherPlaceholderHours()
    };
}

function isValidWeatherCache(cache) {
    return !!(cache
        && cache.weatherCurrent
        && cache.weatherAir
        && Array.isArray(cache.weatherHours)
        && cache.weatherHours.length);
}

function buildWeatherStateFromCache(cache, statusText) {
    var alarms = Array.isArray(cache.weatherAlarms) ? cache.weatherAlarms : [];
    var indexes = Array.isArray(cache.weatherIndexes) ? cache.weatherIndexes : [];
    var hours = Array.isArray(cache.weatherHours) && cache.weatherHours.length
        ? cache.weatherHours
        : buildWeatherPlaceholderHours();

    return {
        hasWeatherData: true,
        weatherLoading: false,
        weatherStatusText: statusText || '',
        weatherError: '',
        weatherLocationName: cache.weatherLocationName || '',
        weatherCoordinateText: cache.weatherCoordinateText || '',
        weatherUpdateTime: cache.weatherUpdateTime || '',
        weatherCurrent: cache.weatherCurrent || buildWeatherPlaceholderCurrent(),
        weatherAir: cache.weatherAir || buildWeatherPlaceholderAir(),
        weatherAlarms: alarms,
        weatherAlertSummary: cache.weatherAlertSummary || alarms[0] || buildWeatherPlaceholderAlert(),
        weatherIndexes: indexes,
        weatherHours: hours
    };
}

function buildWeatherViewData(bundle) {
    var nowGroup = pickFirst(bundle.now && bundle.now.realtime);
    var futureGroup = pickFirst(bundle.future && bundle.future.forecast);
    var hoursGroup = pickFirst(bundle.hours && bundle.hours.forecast_hours);
    var nowInfo = Array.isArray(nowGroup.infos) ? nowGroup.infos[0] || {} : nowGroup.infos || {};
    var firstForecastInfo = Array.isArray(futureGroup.infos) ? futureGroup.infos[0] || {} : {};
    var dayInfo = firstForecastInfo.day || {};
    var fallbackInfo = dayInfo.weather ? dayInfo : {};
    var futureAir = Array.isArray(futureGroup.air) ? pickFirst(futureGroup.air) : futureGroup.air;
    var air = normalizeAir(nowGroup.air || futureAir);
    var currentWeather = nowInfo.weather || fallbackInfo.weather ? {
        weather: nowInfo.weather || fallbackInfo.weather || '--',
        temperatureText: normalizeTemperature(nowInfo.temperature !== undefined ? nowInfo.temperature : fallbackInfo.temperature),
        windText: buildWindText(nowInfo.wind_direction || nowInfo.wind_power || nowInfo.wind_power_v2 ? nowInfo : fallbackInfo)
    } : null;
    var weatherHours = normalizeHours(bundle.hours && bundle.hours.forecast_hours);
    var weatherAlarms = normalizeAlarms(nowGroup.alarms || nowGroup.alarm);
    var weatherIndexes = normalizeIndexes(futureGroup.indexes);
    var locationName = nowGroup.district || nowGroup.city || futureGroup.district || futureGroup.city || hoursGroup.district || hoursGroup.city || '';
    var updateTime = nowGroup.update_time || futureGroup.update_time || hoursGroup.update_time || '';
    var hasWeatherData = !!(currentWeather || air || weatherHours.length || weatherAlarms.length || weatherIndexes.length);

    return {
        hasWeatherData: hasWeatherData,
        weatherLocationName: locationName,
        weatherUpdateTime: updateTime,
        weatherCurrent: currentWeather || buildWeatherPlaceholderCurrent(),
        weatherAir: air || buildWeatherPlaceholderAir(),
        weatherAlarms: weatherAlarms,
        weatherAlertSummary: weatherAlarms[0] || buildWeatherPlaceholderAlert(),
        weatherIndexes: weatherIndexes,
        weatherHours: weatherHours.length ? weatherHours : buildWeatherPlaceholderHours()
    };
}

Page({
    data: {
        uiText: monitorConstants.uiText,
        result: monitorConstants.messages.initialStatus,
        temp: '',
        humi: '',
        heart: '',
        oxyg: '',
        lati: '',
        longi: '',
        deviceAddressName: '',
        deviceAddressDetail: '',
        deviceAddressUpdateTime: '',
        deviceAddressStatusText: '等待设备定位',
        deviceAddressError: '',
        hasWeatherData: buildWeatherPlaceholderState().hasWeatherData,
        weatherLoading: buildWeatherPlaceholderState().weatherLoading,
        weatherStatusText: buildWeatherPlaceholderState().weatherStatusText,
        weatherError: buildWeatherPlaceholderState().weatherError,
        weatherLocationName: buildWeatherPlaceholderState().weatherLocationName,
        weatherCoordinateText: buildWeatherPlaceholderState().weatherCoordinateText,
        weatherUpdateTime: buildWeatherPlaceholderState().weatherUpdateTime,
        weatherCurrent: buildWeatherPlaceholderState().weatherCurrent,
        weatherAir: buildWeatherPlaceholderState().weatherAir,
        weatherAlarms: buildWeatherPlaceholderState().weatherAlarms,
        weatherAlertSummary: buildWeatherPlaceholderState().weatherAlertSummary,
        weatherIndexes: buildWeatherPlaceholderState().weatherIndexes,
        weatherHours: buildWeatherPlaceholderState().weatherHours,
        fall: '',
        alarm: '',
        fallActive: false,
        alarmActive: false,
        showFallModal: false,
        showAlarmModal: false,
        isConnected: false,
        hasShadowData: false,
        canSendCommand: false,
        commandBusy: false,
        lastCommandError: ''
    },

    checkFallAlarm: function(statusData) {
        var fallTriggered = String(statusData.fall) === '1';
        var alarmTriggered = String(statusData.alarm) === '1';

        this.setData({
            fall: statusData.fall,
            alarm: statusData.alarm,
            fallActive: fallTriggered,
            alarmActive: alarmTriggered
        });

        if (fallTriggered && !this.data.showFallModal) {
            this.setData({ showFallModal: true });
            wx.vibrateLong({});
        }

        if (alarmTriggered && !this.data.showAlarmModal) {
            this.setData({ showAlarmModal: true });
            wx.vibrateLong({});
        }
    },

    closeFallModal: function() {
        this.setData({ showFallModal: false });
    },

    closeAlarmModal: function() {
        this.setData({ showAlarmModal: false });
    },

    touchBtn_gettoken: function() {
        this.gettoken();
    },

    touchBtn_getshadow: function() {
        this.getshadow('user-refresh');
    },

    touchBtn_reset: function() {
        if (!this.data.canSendCommand || this.data.commandBusy) {
            return;
        }

        this.sendCommand('reset', 'reset');
    },

    touchBtn_reboot: function() {
        if (!this.data.canSendCommand || this.data.commandBusy) {
            return;
        }

        this.sendCommand('reboot', 'reboot');
    },

    updateCommandAvailability: function(nextData) {
        var data = nextData || {};
        var isConnected = data.isConnected !== undefined ? data.isConnected : this.data.isConnected;
        var hasShadowData = data.hasShadowData !== undefined ? data.hasShadowData : this.data.hasShadowData;
        var commandBusy = data.commandBusy !== undefined ? data.commandBusy : this.data.commandBusy;

        data.canSendCommand = !!(isConnected && hasShadowData && !commandBusy);
        this.setData(data);
    },

    resetDeviceAddress: function(statusText) {
        this.deviceAddressRequestId = 0;
        this.deviceAddressPendingKey = '';
        this.deviceAddressResolvedKey = '';
        this.setData({
            deviceAddressName: '',
            deviceAddressDetail: '',
            deviceAddressUpdateTime: '',
            deviceAddressStatusText: statusText || '等待设备定位',
            deviceAddressError: ''
        });
    },

    readWeatherCache: function() {
        var cache;

        try {
            cache = wx.getStorageSync(WEATHER_CACHE_KEY);
        } catch (err) {
            writeLog('[Verify][Weather] read cache failed', err);
            return null;
        }

        return isValidWeatherCache(cache) ? cache : null;
    },

    writeWeatherCache: function(viewData) {
        var payload;

        if (!viewData || !viewData.hasWeatherData) {
            return;
        }

        payload = {
            weatherLocationName: viewData.weatherLocationName || '',
            weatherCoordinateText: viewData.weatherCoordinateText || '',
            weatherUpdateTime: viewData.weatherUpdateTime || '',
            weatherCurrent: viewData.weatherCurrent || buildWeatherPlaceholderCurrent(),
            weatherAir: viewData.weatherAir || buildWeatherPlaceholderAir(),
            weatherAlarms: Array.isArray(viewData.weatherAlarms) ? viewData.weatherAlarms : [],
            weatherAlertSummary: viewData.weatherAlertSummary || buildWeatherPlaceholderAlert(),
            weatherIndexes: Array.isArray(viewData.weatherIndexes) ? viewData.weatherIndexes : [],
            weatherHours: Array.isArray(viewData.weatherHours) && viewData.weatherHours.length
                ? viewData.weatherHours
                : buildWeatherPlaceholderHours(),
            cachedAt: Date.now()
        };

        try {
            wx.setStorageSync(WEATHER_CACHE_KEY, payload);
        } catch (err) {
            writeLog('[Verify][Weather] write cache failed', err);
        }
    },

    restoreWeatherPanel: function(statusText) {
        var cache = this.readWeatherCache();

        this.setData(cache
            ? buildWeatherStateFromCache(cache, statusText)
            : buildWeatherPlaceholderState(statusText));

        return !!cache;
    },

    resetWeather: function(statusText) {
        this.weatherRequestId = 0;
        this.weatherPendingKey = '';
        this.weatherResolvedKey = '';
        this.weatherLastRequestAt = 0;
        this.restoreWeatherPanel(statusText);
    },

    applyLibraryStatusLocation: function(statusData) {
        var origin = LIBRARY_DEVICE_LOCATION;

        if (!USE_LIBRARY_DEVICE_LOCATION
            || !origin
            || !locationUtils.isValidCoordinate(origin.latitude, origin.longitude)) {
            return null;
        }

        statusData.lati = origin.latitude;
        statusData.longi = origin.longitude;
        return origin;
    },

    applyLibraryDeviceLocation: function(source) {
        var that = this;
        var origin = LIBRARY_DEVICE_LOCATION;
        var latitude = origin && origin.latitude;
        var longitude = origin && origin.longitude;
        var label = origin && origin.title ? origin.title : 'library';
        var coordinateKey;
        var requestId;

        source = source || 'unknown';

        if (!USE_LIBRARY_DEVICE_LOCATION
            || !locationUtils.isValidCoordinate(latitude, longitude)) {
            return false;
        }

        coordinateKey = buildCoordinateKey(latitude, longitude);

        this.updateWeatherCoordinateStatus(latitude, longitude);
        this.requestDeviceWeather(latitude, longitude);

        if (this.deviceAddressResolvedKey === coordinateKey
            && this.data.deviceAddressName
            && this.data.deviceAddressDetail) {
            return true;
        }

        if (this.deviceAddressPendingKey === coordinateKey) {
            return true;
        }

        this.deviceAddressRequestSeq = (this.deviceAddressRequestSeq || 0) + 1;
        requestId = this.deviceAddressRequestSeq;
        this.deviceAddressRequestId = requestId;
        this.deviceAddressPendingKey = coordinateKey;

        this.setData({
            deviceAddressName: this.data.deviceAddressName || label,
            deviceAddressDetail: this.data.deviceAddressDetail || '',
            deviceAddressStatusText: this.data.deviceAddressName ? '' : '地址解析中',
            deviceAddressError: ''
        });

        tencentMapService.requestReverseGeocoder({
            latitude: latitude,
            longitude: longitude,
            success: function(result) {
                var displayAddress = campusLocationService.buildDisplayAddress({
                    latitude: latitude,
                    longitude: longitude,
                    title: result.title || result.address || label,
                    detail: result.detail || result.address || '',
                    address: result.address || ''
                });
                var addressName = displayAddress.title || result.title || result.address || label;
                var addressDetail = displayAddress.detail || result.detail || result.address || '';

                if (that.deviceAddressRequestId !== requestId) {
                    return;
                }

                that.deviceAddressResolvedKey = coordinateKey;
                that.deviceAddressPendingKey = '';
                that.setData({
                    deviceAddressName: addressName,
                    deviceAddressDetail: addressDetail,
                    deviceAddressUpdateTime: locationUtils.formatTime(new Date()),
                    deviceAddressStatusText: addressName ? '' : '未解析到地址',
                    deviceAddressError: ''
                });
            },
            fail: function(err) {
                if (that.deviceAddressRequestId !== requestId) {
                    return;
                }

                that.deviceAddressPendingKey = '';
                that.setData({
                    deviceAddressName: label,
                    deviceAddressDetail: '',
                    deviceAddressUpdateTime: '',
                    deviceAddressStatusText: '',
                    deviceAddressError: err.message || '腾讯地图地址解析失败'
                });
            },
            complete: function() {
                if (that.deviceAddressRequestId === requestId) {
                    that.deviceAddressPendingKey = '';
                }
            }
        });

        writeLog('[Verify][Monitor] library device location loaded', {
            source: source,
            latitude: latitude,
            longitude: longitude,
            label: label
        });

        return true;
    },

    requestDeviceWeather: function(lati, longi) {
        var that = this;
        var latitude = parseFloat(lati);
        var longitude = parseFloat(longi);
        var coordinateKey;
        var coordinateText;
        var requestId;
        var requestStartedAt;
        var bundle = {};
        var errors = [];
        var tasks = [{
            key: 'hours',
            type: 'hours',
            addedFields: 'air'
        }, {
            key: 'now',
            type: 'now',
            addedFields: 'air,alarm'
        }, {
            key: 'future',
            type: 'future',
            addedFields: 'air,index',
            getMd: 1
        }];

        function finishWeatherRequest() {
            var viewData;
            var errorText;
            var currentWeatherData;

            if (that.weatherRequestId !== requestId) {
                return;
            }

            that.weatherPendingKey = '';
            that.weatherResolvedKey = coordinateKey;
            that.weatherLastRequestAt = requestStartedAt;
            viewData = buildWeatherViewData(bundle);
            viewData.weatherCoordinateText = coordinateText;
            errorText = viewData.hasWeatherData ? '' : errors[0] || '天气查询失败';

            if (!viewData.hasWeatherData) {
                currentWeatherData = that.data.hasWeatherData ? {
                    weatherLoading: false,
                    weatherStatusText: that.data.weatherStatusText,
                    weatherError: errorText,
                    weatherCoordinateText: coordinateText
                } : buildWeatherPlaceholderState('天气查询失败');
                currentWeatherData.weatherCoordinateText = coordinateText;
                currentWeatherData.weatherError = errorText;
                that.setData(currentWeatherData);
                return;
            }

            viewData.weatherLoading = false;
            viewData.weatherStatusText = '';
            viewData.weatherError = '';
            that.setData(viewData);
            that.writeWeatherCache(viewData);
        }

        function runTask(index) {
            var task = tasks[index];

            if (that.weatherRequestId !== requestId) {
                return;
            }

            if (!task) {
                finishWeatherRequest();
                return;
            }

            tencentMapService.requestWeather({
                latitude: latitude,
                longitude: longitude,
                type: task.type,
                addedFields: task.addedFields,
                getMd: task.getMd,
                success: function(result) {
                    bundle[task.key] = result || {};
                },
                fail: function(err) {
                    errors.push(err.message || '天气查询失败');
                },
                complete: function() {
                    if (that.weatherRequestId !== requestId) {
                        return;
                    }

                    setTimeout(function() {
                        runTask(index + 1);
                    }, WEATHER_REQUEST_DELAY);
                }
            });
        }

        coordinateText = buildCoordinateText(latitude, longitude);

        if (!coordinateText) {
            this.setData(this.data.hasWeatherData ? {
                weatherLoading: false,
                weatherStatusText: lati || longi ? '设备影子未返回有效 GPS 坐标' : '未读取到设备 GPS 坐标',
                weatherError: '',
                weatherCoordinateText: ''
            } : buildWeatherPlaceholderState(lati || longi ? '设备影子未返回有效 GPS 坐标' : '未读取到设备 GPS 坐标'));
            return;
        }

        coordinateKey = buildWeatherCoordinateKey(latitude, longitude);
        requestStartedAt = Date.now();

        if (this.weatherPendingKey === coordinateKey) {
            this.setData({
                weatherLoading: true,
                weatherStatusText: this.data.hasWeatherData ? this.data.weatherStatusText : '已读取设备坐标',
                weatherError: '',
                weatherCoordinateText: coordinateText
            });
            return;
        }

        if (this.weatherResolvedKey === coordinateKey
            && requestStartedAt - (this.weatherLastRequestAt || 0) < WEATHER_REFRESH_INTERVAL
            && (this.data.hasWeatherData || this.data.weatherError)) {
            if (!this.data.weatherCoordinateText) {
                this.setData({
                    weatherCoordinateText: coordinateText
                });
            }
            return;
        }

        this.weatherRequestSeq = (this.weatherRequestSeq || 0) + 1;
        requestId = this.weatherRequestSeq;
        this.weatherRequestId = requestId;
        this.weatherPendingKey = coordinateKey;

        this.setData({
            weatherLoading: true,
            weatherStatusText: this.data.hasWeatherData ? this.data.weatherStatusText : '已读取设备坐标',
            weatherError: '',
            weatherCoordinateText: coordinateText
        });

        runTask(0);
    },

    updateWeatherCoordinateStatus: function(lati, longi) {
        var latitude = parseFloat(lati);
        var longitude = parseFloat(longi);
        var coordinateText = buildCoordinateText(latitude, longitude);

        if (!coordinateText) {
            this.setData(this.data.hasWeatherData ? {
                weatherLoading: false,
                weatherStatusText: lati || longi ? '设备影子未返回有效 GPS 坐标' : '未读取到设备 GPS 坐标',
                weatherError: '',
                weatherCoordinateText: ''
            } : buildWeatherPlaceholderState(lati || longi ? '设备影子未返回有效 GPS 坐标' : '未读取到设备 GPS 坐标'));
            return false;
        }

        this.setData({
            weatherStatusText: this.data.hasWeatherData ? this.data.weatherStatusText : '已读取设备坐标，准备查询天气',
            weatherError: '',
            weatherCoordinateText: coordinateText
        });
        return true;
    },

    resolveDeviceAddress: function(lati, longi) {
        var that = this;
        var latitude = parseFloat(lati);
        var longitude = parseFloat(longi);
        var coordinateKey;
        var requestId;

        if (!locationUtils.isValidCoordinate(latitude, longitude)) {
            this.resetDeviceAddress('等待有效坐标');
            return;
        }

        coordinateKey = buildCoordinateKey(latitude, longitude);

        if (this.deviceAddressResolvedKey === coordinateKey && this.data.deviceAddressName) {
            if (!this.data.hasWeatherData && !this.data.weatherLoading) {
                this.requestDeviceWeather(latitude, longitude);
            }
            return;
        }

        if (this.deviceAddressPendingKey === coordinateKey) {
            return;
        }

        this.deviceAddressRequestSeq = (this.deviceAddressRequestSeq || 0) + 1;
        requestId = this.deviceAddressRequestSeq;
        this.deviceAddressRequestId = requestId;
        this.deviceAddressPendingKey = coordinateKey;

        this.setData({
            deviceAddressStatusText: '地址解析中',
            deviceAddressError: ''
        });

        coordinateTranslator.translateWgs84ToTencent({
            latitude: latitude,
            longitude: longitude,
            success: function(translated) {
                if (that.deviceAddressRequestId !== requestId) {
                    return;
                }

                that.requestDeviceWeather(translated.latitude, translated.longitude);

                tencentMapService.requestReverseGeocoder({
                    latitude: translated.latitude,
                    longitude: translated.longitude,
                    success: function(result) {
                        var displayAddress = campusLocationService.buildDisplayAddress({
                            latitude: translated.latitude,
                            longitude: translated.longitude,
                            title: result.title || result.address || '',
                            detail: result.detail || result.address || '',
                            address: result.address || ''
                        });
                        var addressName = displayAddress.title || result.title || result.address || '';
                        var addressDetail = displayAddress.detail || result.detail || result.address || '';

                        if (that.deviceAddressRequestId !== requestId) {
                            return;
                        }

                        that.deviceAddressResolvedKey = coordinateKey;
                        that.deviceAddressPendingKey = '';
                        that.setData({
                            deviceAddressName: addressName,
                            deviceAddressDetail: addressDetail,
                            deviceAddressUpdateTime: locationUtils.formatTime(new Date()),
                            deviceAddressStatusText: addressName ? '' : '未解析到地址',
                            deviceAddressError: ''
                        });
                    },
                    fail: function(err) {
                        if (that.deviceAddressRequestId !== requestId) {
                            return;
                        }

                        that.deviceAddressPendingKey = '';
                        that.setData({
                            deviceAddressName: '',
                            deviceAddressDetail: '',
                            deviceAddressUpdateTime: '',
                            deviceAddressStatusText: '地址解析失败',
                            deviceAddressError: err.message || '腾讯地图地址解析失败'
                        });
                    },
                    complete: function() {
                        if (that.deviceAddressRequestId === requestId) {
                            that.deviceAddressPendingKey = '';
                        }
                    }
                });
            },
            fail: function(err) {
                if (that.deviceAddressRequestId !== requestId) {
                    return;
                }

                that.deviceAddressPendingKey = '';
                that.setData({
                    deviceAddressName: '',
                    deviceAddressDetail: '',
                    deviceAddressUpdateTime: '',
                    deviceAddressStatusText: '坐标转换失败',
                    deviceAddressError: err.message || '腾讯地图坐标转换失败'
                });
            }
        });
    },

    startShadowPolling: function() {
        var that = this;

        if (this.timer) {
            return;
        }

        this.timer = setInterval(function() {
            that.getshadow('timer-5s');
        }, monitorConstants.pollingInterval);
    },

    stopShadowPolling: function() {
        if (!this.timer) {
            return;
        }

        clearInterval(this.timer);
        this.timer = null;
    },

    gettoken: function() {
        var that = this;

        tokenService.requestToken({
            success: function(token, res) {
                var tokenPreview = token ? token.slice(0, 8) + '...' : '';

                that.updateCommandAvailability({
                    result: res && res.fromCache ? 'Token 刷新失败，已使用本地 Token' : monitorConstants.messages.connected,
                    isConnected: true,
                    hasShadowData: false,
                    commandBusy: false,
                    lastCommandError: ''
                });
                that.resetDeviceAddress('等待设备定位');
                that.resetWeather('等待设备坐标');
                that.applyLibraryDeviceLocation('after-connect');

                writeLog('[Verify][Token] connect success', {
                    statusCode: res && res.statusCode,
                    tokenPreview: tokenPreview
                });

                that.getshadow('after-connect');
                that.startShadowPolling();
            },
            fail: function(err) {
                that.stopShadowPolling();
                that.updateCommandAvailability({
                    result: err.message,
                    isConnected: false,
                    hasShadowData: false,
                    commandBusy: false,
                    lastCommandError: ''
                });
                that.resetDeviceAddress('等待设备定位');
                that.resetWeather('设备连接失败，无法获取坐标');
                writeLog('[Verify][Token] connect failed', err);
            }
        });
    },

    sendCommand: function(commandName, commandValue) {
        var that = this;

        if (!this.data.canSendCommand || this.data.commandBusy) {
            wx.showToast({
                title: monitorConstants.messages.commandUnavailable,
                icon: 'none',
                duration: 1500
            });
            return;
        }

        this.updateCommandAvailability({
            commandBusy: true,
            lastCommandError: ''
        });

        writeLog('[Verify][Command] send start', {
            commandName: commandName,
            commandValue: commandValue
        });

        deviceCommandService.sendDeviceCommand(commandName, commandValue, {
            success: function(res) {
                writeLog('[Verify][Command] send success', {
                    commandName: commandName,
                    commandValue: commandValue,
                    statusCode: res && res.statusCode,
                    response: res && res.data
                });

                that.updateCommandAvailability({
                    result: commandName + monitorConstants.messages.commandSuccessSuffix,
                    commandBusy: false,
                    lastCommandError: ''
                });
            },
            fail: function(err) {
                that.updateCommandAvailability({
                    result: commandName + monitorConstants.messages.commandFailSuffix,
                    commandBusy: false,
                    lastCommandError: err.message || monitorConstants.messages.commandFailed
                });

                writeLog('[Verify][Command] send failed', {
                    commandName: commandName,
                    commandValue: commandValue,
                    error: err
                });
            }
        });
    },

    getshadow: function(source) {
        var that = this;

        source = source || 'unknown';

        deviceShadowService.requestDeviceShadow({
            success: function(properties, res) {
                var statusData = deviceShadowService.mapPropertiesToStatus(properties);
                var libraryLocation;

                statusData.result = monitorConstants.messages.shadowReady;
                statusData.isConnected = true;
                statusData.hasShadowData = true;
                statusData.lastCommandError = '';
                libraryLocation = that.applyLibraryStatusLocation(statusData);

                that.updateCommandAvailability(statusData);
                that.checkFallAlarm(statusData);
                if (libraryLocation) {
                    that.applyLibraryDeviceLocation(source);
                } else {
                    that.updateWeatherCoordinateStatus(statusData.lati, statusData.longi);
                    that.resolveDeviceAddress(statusData.lati, statusData.longi);
                }

                writeLog('[Verify][Monitor] shadow updated', {
                    source: source,
                    statusCode: res && res.statusCode,
                    temp: statusData.temp,
                    humi: statusData.humi,
                    heart: statusData.heart,
                    oxyg: statusData.oxyg,
                    lati: statusData.lati,
                    longi: statusData.longi
                });
            },
            fail: function(err) {
                that.updateCommandAvailability({
                    result: err.message,
                    isConnected: !!tokenService.getStoredToken(),
                    hasShadowData: false
                });
                if (!that.applyLibraryDeviceLocation(source + '-shadow-fail')) {
                    that.setData({
                        hasWeatherData: false,
                        weatherLoading: false,
                        weatherStatusText: '设备影子数据获取失败，无法获取坐标',
                        weatherError: err.message || '设备影子数据获取失败',
                        weatherLocationName: '',
                        weatherCoordinateText: '',
                        weatherUpdateTime: '',
                        weatherCurrent: buildWeatherPlaceholderCurrent(),
                        weatherAir: buildWeatherPlaceholderAir(),
                        weatherAlarms: [],
                        weatherAlertSummary: buildWeatherPlaceholderAlert(),
                        weatherIndexes: [],
                        weatherHours: buildWeatherPlaceholderHours()
                    });
                }

                writeLog('[Verify][Monitor] shadow update failed', {
                    source: source,
                    error: err
                });
            }
        });
    },

    onLoad: function() {
        this.timer = null;
        this.weatherRequestId = 0;
        this.weatherPendingKey = '';
        this.weatherResolvedKey = '';
        this.weatherLastRequestAt = 0;
    },

    onShow: function() {
        this.stopShadowPolling();
        this.updateCommandAvailability({
            result: monitorConstants.messages.initialStatus,
            isConnected: false,
            hasShadowData: false,
            commandBusy: false,
            lastCommandError: ''
        });
        this.resetDeviceAddress('等待设备定位');
        this.resetWeather('等待设备坐标');
        this.gettoken();
    },

    onHide: function() {
        this.stopShadowPolling();
    },

    onUnload: function() {
        this.stopShadowPolling();
    }
});
