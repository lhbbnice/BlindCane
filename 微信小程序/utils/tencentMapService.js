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

function mapSearchResult(item, index) {
    var location = item && item.location ? item.location : {};

    return {
        id: 'search_' + index + '_' + Date.now(),
        title: item.title || 'unknown destination',
        address: item.address || '',
        latitude: location.lat,
        longitude: location.lng,
        source: 'search'
    };
}

function pickReverseAddressName(result) {
    var formattedAddresses = result && result.formatted_addresses ? result.formatted_addresses : {};
    var pois = result && Array.isArray(result.pois) ? result.pois : [];
    var standardAddress = result && result.standard_address ? result.standard_address : '';
    var recommend = formattedAddresses.recommend || '';
    var nearestPoi = pois[0] && pois[0].title ? pois[0].title : '';
    var poiAddress = pois[0] && pois[0].address ? pois[0].address : '';

    if (standardAddress) {
        return standardAddress;
    }

    if (recommend && nearestPoi && recommend !== nearestPoi) {
        return recommend + '(' + nearestPoi + '附近)';
    }

    if (recommend) {
        return recommend;
    }

    if (nearestPoi && poiAddress) {
        return poiAddress + ' ' + nearestPoi + '附近';
    }

    if (nearestPoi) {
        return nearestPoi + '附近';
    }

    if (formattedAddresses.rough) {
        return formattedAddresses.rough;
    }

    return result && result.address ? result.address : '';
}

function joinAddressParts(parts) {
    var result = [];

    parts.forEach(function(part) {
        if (part && result.indexOf(part) === -1) {
            result.push(part);
        }
    });

    return result.join(' ');
}

function buildReverseAddressDetail(result) {
    var formattedAddresses = result && result.formatted_addresses ? result.formatted_addresses : {};
    var pois = result && Array.isArray(result.pois) ? result.pois : [];
    var address = result && result.address ? result.address : '';
    var standardAddress = result && result.standard_address ? result.standard_address : '';
    var recommend = formattedAddresses.recommend || '';
    var rough = formattedAddresses.rough || '';
    var nearestPoi = pois[0] || {};
    var nearestPoiText = '';

    if (nearestPoi.title) {
        nearestPoiText = nearestPoi.title + '附近';
    }

    if (nearestPoi.address && nearestPoi.title) {
        nearestPoiText = nearestPoi.address + ' ' + nearestPoi.title + '附近';
    }

    return joinAddressParts([
        address,
        standardAddress,
        recommend,
        nearestPoiText,
        rough
    ]);
}

function requestReverseGeocoder(options) {
    var latitude;
    var longitude;

    options = options || {};
    latitude = options.latitude;
    longitude = options.longitude;

    if (!locationUtils.isValidCoordinate(latitude, longitude)) {
        if (options.fail) {
            options.fail(buildError('设备坐标格式无效'));
        }
        return;
    }

    wx.request({
        url: tencentMapConfig.reverseGeocoderUrl,
        method: 'GET',
        data: {
            location: latitude + ',' + longitude,
            get_poi: 1,
            poi_options: 'radius=500;page_size=5;policy=2',
            key: tencentMapConfig.key
        },
        success: function(res) {
            var responseData = res && res.data ? res.data : {};
            var result = responseData.result || {};
            var addressName;
            var addressDetail;

            if (Number(responseData.status) !== 0) {
                if (options.fail) {
                    options.fail(buildError(getTencentErrorMessage('地址解析失败', res), {
                        response: res
                    }));
                }
                return;
            }

            addressName = pickReverseAddressName(result);
            addressDetail = buildReverseAddressDetail(result);

            if (!addressName) {
                if (options.fail) {
                    options.fail(buildError('腾讯地址解析结果为空', {
                        response: res
                    }));
                }
                return;
            }

            if (options.success) {
                options.success({
                    title: addressName,
                    detail: addressDetail || addressName,
                    address: result.address || '',
                    rawResponse: res
                });
            }
        },
        fail: function(err) {
            if (options.fail) {
                options.fail(buildError('请求腾讯地址解析接口失败', {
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

function requestPlaceSearch(options) {
    var keyword;
    var latitude;
    var longitude;
    var radius;

    options = options || {};
    keyword = String(options.keyword || '').replace(/^\s+|\s+$/g, '');
    latitude = options.latitude;
    longitude = options.longitude;
    radius = options.radius || 5000;

    if (!keyword) {
        if (options.fail) {
            options.fail(buildError('请输入终点关键词'));
        }
        return;
    }

    if (!locationUtils.isValidCoordinate(latitude, longitude)) {
        if (options.fail) {
            options.fail(buildError('请先获取起点位置'));
        }
        return;
    }

    wx.request({
        url: tencentMapConfig.placeSearchUrl,
        method: 'GET',
        data: {
            keyword: keyword,
            boundary: 'nearby(' + latitude + ',' + longitude + ',' + radius + ')',
            key: tencentMapConfig.key
        },
        success: function(res) {
            var responseData = res && res.data ? res.data : {};
            var results;

            if (Number(responseData.status) !== 0) {
                if (options.fail) {
                    options.fail(buildError(getTencentErrorMessage('终点搜索失败', res), {
                        response: res
                    }));
                }
                return;
            }

            results = (responseData.data || []).map(mapSearchResult).filter(function(item) {
                return locationUtils.isValidCoordinate(item.latitude, item.longitude);
            });

            if (options.success) {
                options.success({
                    results: results,
                    rawResponse: res
                });
            }
        },
        fail: function(err) {
            if (options.fail) {
                options.fail(buildError('请求腾讯地点搜索接口失败', {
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

function buildAddedFields(addedFields) {
    if (Array.isArray(addedFields)) {
        return addedFields.filter(function(field) {
            return !!field;
        }).join(',');
    }

    return addedFields ? String(addedFields) : '';
}

function requestWeather(options) {
    var latitude;
    var longitude;
    var type;
    var addedFields;
    var requestData;

    options = options || {};
    latitude = options.latitude;
    longitude = options.longitude;
    type = options.type || 'now';
    addedFields = buildAddedFields(options.addedFields);

    if (!locationUtils.isValidCoordinate(latitude, longitude)) {
        if (options.fail) {
            options.fail(buildError('天气查询坐标格式无效'));
        }
        if (options.complete) {
            options.complete();
        }
        return;
    }

    requestData = {
        location: latitude + ',' + longitude,
        type: type,
        key: tencentMapConfig.key
    };

    if (addedFields) {
        requestData.added_fields = addedFields;
    }

    if (type === 'future' && options.getMd !== undefined) {
        requestData.get_md = options.getMd;
    }

    wx.request({
        url: tencentMapConfig.weatherUrl,
        method: 'GET',
        data: requestData,
        success: function(res) {
            var responseData = res && res.data ? res.data : {};

            if (Number(responseData.status) !== 0) {
                if (options.fail) {
                    options.fail(buildError(getTencentErrorMessage('天气查询失败', res), {
                        response: res
                    }));
                }
                return;
            }

            if (options.success) {
                options.success(responseData.result || {}, res);
            }
        },
        fail: function(err) {
            if (options.fail) {
                options.fail(buildError('请求腾讯天气接口失败', {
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

function requestPlaceSuggestion(options) {
    var keyword;
    var latitude;
    var longitude;
    var requestData;

    options = options || {};
    keyword = String(options.keyword || '').replace(/^\s+|\s+$/g, '');
    latitude = options.latitude;
    longitude = options.longitude;

    if (!keyword) {
        if (options.success) {
            options.success({ results: [] });
        }
        return;
    }

    requestData = {
        keyword: keyword,
        key: tencentMapConfig.key
    };

    if (locationUtils.isValidCoordinate(latitude, longitude)) {
        requestData.location = latitude + ',' + longitude;
    }

    wx.request({
        url: tencentMapConfig.placeSuggestionUrl,
        method: 'GET',
        data: requestData,
        success: function(res) {
            var responseData = res && res.data ? res.data : {};
            var results;

            if (Number(responseData.status) !== 0) {
                if (options.fail) {
                    options.fail(buildError(getTencentErrorMessage('地点建议失败', res), {
                        response: res
                    }));
                }
                return;
            }

            results = (responseData.data || []).map(mapSearchResult).filter(function(item) {
                return locationUtils.isValidCoordinate(item.latitude, item.longitude);
            });

            if (options.success) {
                options.success({ results: results });
            }
        },
        fail: function(err) {
            if (options.fail) {
                options.fail(buildError('请求腾讯地点建议接口失败', { error: err }));
            }
        }
    });
}

module.exports = {
    requestReverseGeocoder: requestReverseGeocoder,
    requestPlaceSearch: requestPlaceSearch,
    requestPlaceSuggestion: requestPlaceSuggestion,
    requestWeather: requestWeather
};
