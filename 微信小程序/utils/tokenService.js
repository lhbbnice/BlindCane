var config = require('./huaweiConfig');

function getStoredToken() {
    return wx.getStorageSync(config.storageKeys.token) || '';
}

function saveToken(token) {
    wx.setStorageSync(config.storageKeys.token, token);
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

function buildIamPayload(userName) {
    return {
        auth: {
            identity: {
                methods: ['password'],
                password: {
                    user: {
                        name: userName,
                        password: config.iam.password,
                        domain: {
                            name: config.iam.domain
                        }
                    }
                }
            },
            scope: {
                project: {
                    name: config.iam.projectName
                }
            }
        }
    };
}

function extractToken(res) {
    if (!res || !res.header) {
        return '';
    }

    return res.header['X-Subject-Token'] || res.header['x-subject-token'] || '';
}

function requestTokenWithUser(userName, options) {
    wx.request({
        url: config.iam.url,
        data: buildIamPayload(userName),
        method: 'POST',
        header: {
            'content-type': 'application/json'
        },
        success: function(res) {
            var token = extractToken(res);

            if (!token) {
                if (options.fail) {
                    options.fail(buildError('token response missing X-Subject-Token', {
                        userName: userName,
                        response: res
                    }));
                }
                return;
            }

            saveToken(token);

            if (options.success) {
                options.success(token, res);
            }
        },
        fail: function(err) {
            if (options.fail) {
                options.fail(buildError('request token failed', {
                    userName: userName,
                    error: err
                }));
            }
        },
        complete: options.complete
    });
}

function requestToken(options) {
    var users = config.iam.users || [];
    var index = 0;
    var errors = [];

    options = options || {};

    function tryNext() {
        var userName = users[index];

        if (!userName) {
            var cachedToken = getStoredToken();

            if (cachedToken) {
                var cachedResponse = {
                    fromCache: true,
                    message: 'IAM token refresh failed, using cached token',
                    errors: errors
                };

                if (options.success) {
                    options.success(cachedToken, cachedResponse);
                }
                if (options.complete) {
                    options.complete(cachedResponse);
                }
                return;
            }

            if (options.fail) {
                options.fail(buildError('all IAM users failed', {
                    errors: errors
                }));
            }
            if (options.complete) {
                options.complete();
            }
            return;
        }

        requestTokenWithUser(userName, {
            success: function(token, res) {
                if (options.success) {
                    options.success(token, res);
                }
                if (options.complete) {
                    options.complete(res);
                }
            },
            fail: function(error) {
                errors.push(error);
                index += 1;
                tryNext();
            }
        });
    }

    tryNext();
}

module.exports = {
    getStoredToken: getStoredToken,
    requestToken: requestToken
};
