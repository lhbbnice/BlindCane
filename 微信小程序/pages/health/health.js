var tokenService = require('../../utils/tokenService');
var deviceShadowService = require('../../utils/deviceShadowService');
var aiHealthService = require('../../utils/aiHealthService');
var healthConstants = require('../../utils/constants/health');

var EMPTY_HEALTH_DATA = {
    oxygenLevel: 0,
    heartRate: 0,
    temperature: 0,
    humidity: 0
};

var HISTORY_WINDOW_MS = 60000;
var MAX_HISTORY_SIZE = 12;
var AI_COOLDOWN = 60000;
var METRIC_DEFINITIONS = aiHealthService.getMetricDefinitions();

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function toPositiveNumber(value) {
    var parsed = Number(value);

    return isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function hasAnyHealthData(data) {
    return data.oxygenLevel > 0 || data.heartRate > 0 || data.temperature > 0 || data.humidity > 0;
}

function formatClock(date) {
    var hours = date.getHours();
    var minutes = date.getMinutes();
    var seconds = date.getSeconds();

    return (hours < 10 ? '0' + hours : String(hours)) + ':' +
        (minutes < 10 ? '0' + minutes : String(minutes)) + ':' +
        (seconds < 10 ? '0' + seconds : String(seconds));
}

function formatScoreValue(score) {
    return typeof score === 'number' && score >= 0 ? String(score) : '--';
}

function getProgress(key, value) {
    if (key === 'heartRate') {
        return clamp(Math.round((value / 140) * 100), 0, 100);
    }

    if (key === 'temperature') {
        return clamp(Math.round((value / 40) * 100), 0, 100);
    }

    return clamp(Math.round(value), 0, 100);
}

function getMetricState(metricKey, value, analysisResult) {
    var metricItems = analysisResult && analysisResult.metricItems ? analysisResult.metricItems : [];
    var target = metricItems.filter(function(item) {
        return item.key === metricKey;
    })[0];

    if (!value) {
        return {
            state: 'warning',
            stateText: '无数据',
            description: '暂无设备数据'
        };
    }

    if (!target) {
        return {
            state: 'normal',
            stateText: '已采集',
            description: '等待综合评估'
        };
    }

    if (target.severity === 'warning') {
        return {
            state: 'danger',
            stateText: '需关注',
            description: target.directionText + '，' + target.trendText
        };
    }

    if (target.severity === 'notice') {
        return {
            state: 'warning',
            stateText: '波动',
            description: target.directionText === '正常' ? target.trendText : target.directionText + '，' + target.trendText
        };
    }

    return {
        state: 'normal',
        stateText: '平稳',
        description: target.trendText
    };
}

function buildMetrics(healthData, hasDeviceData, analysisResult) {
    return healthConstants.metrics.map(function(metric) {
        var value = healthData[metric.key] || 0;
        var progress = hasDeviceData ? getProgress(metric.key, value) : 0;
        var stateInfo = getMetricState(metric.key, value, analysisResult);

        return {
            key: metric.key,
            title: metric.title,
            unit: metric.unit,
            color: metric.color,
            valueText: hasDeviceData && value > 0 ? String(value) : '--',
            progress: progress,
            progressStyle: 'width: ' + progress + '%; background: ' + metric.color + ';',
            state: stateInfo.state,
            stateText: stateInfo.stateText,
            description: stateInfo.description
        };
    });
}

function getScoreTone(score) {
    if (score >= 85) {
        return {
            className: 'score-normal',
            color: '#3ecf8e'
        };
    }

    if (score >= 70) {
        return {
            className: 'score-warning',
            color: '#f29b2b'
        };
    }

    return {
        className: 'score-danger',
        color: '#ef5350'
    };
}

function buildScoreRingStyle(score, color) {
    var safeScore = clamp(Number(score) || 0, 0, 100);

    return 'background: conic-gradient(' + color + ' 0% ' + safeScore +
        '%, rgba(255,255,255,0.08) ' + safeScore + '% 100%);';
}

function getHealthDataHash(data) {
    return [
        data.oxygenLevel,
        data.heartRate,
        data.temperature,
        data.humidity
    ].join('-');
}

function normalizeAdviceLines(lines) {
    if (!lines || !lines.length) {
        return ['已生成健康评估，暂无额外建议。'];
    }

    return lines;
}

function getToastTitle(message, fallback) {
    var title = String(message || fallback || '');

    return title.length > 18 ? title.slice(0, 18) + '...' : title;
}

function roundTo(value, digits) {
    var factor = Math.pow(10, digits || 0);

    return Math.round(value * factor) / factor;
}

function cloneHealthData(healthData) {
    return {
        oxygenLevel: healthData.oxygenLevel,
        heartRate: healthData.heartRate,
        temperature: healthData.temperature,
        humidity: healthData.humidity
    };
}

function isMetricAbnormal(metricKey, value) {
    var definition = METRIC_DEFINITIONS[metricKey];

    if (!definition || !value) {
        return false;
    }

    return value < definition.idealMin || value > definition.idealMax;
}

function getTrendDirection(values) {
    var first;
    var last;

    if (!values || values.length < 2) {
        return 'stable';
    }

    first = values[0];
    last = values[values.length - 1];

    if (last - first > 1) {
        return 'up';
    }

    if (first - last > 1) {
        return 'down';
    }

    return 'stable';
}

function buildHistoryContext(history) {
    var trends = {};

    Object.keys(METRIC_DEFINITIONS).forEach(function(metricKey) {
        var values = history
            .map(function(item) {
                return Number(item[metricKey]) || 0;
            })
            .filter(function(value) {
                return value > 0;
            });
        var abnormalStreak = 0;
        var count = values.length;
        var sum = 0;

        if (!count) {
            trends[metricKey] = {
                count: 0,
                average: 0,
                min: 0,
                max: 0,
                abnormalStreak: 0,
                direction: 'unknown'
            };
            return;
        }

        history.slice().reverse().some(function(item) {
            var value = Number(item[metricKey]) || 0;

            if (!value || !isMetricAbnormal(metricKey, value)) {
                return true;
            }

            abnormalStreak += 1;
            return false;
        });

        values.forEach(function(value) {
            sum += value;
        });

        trends[metricKey] = {
            count: count,
            average: roundTo(sum / count, 1),
            min: Math.min.apply(null, values),
            max: Math.max.apply(null, values),
            abnormalStreak: abnormalStreak,
            direction: getTrendDirection(values)
        };
    });

    return {
        sampleCount: history.length,
        windowMs: HISTORY_WINDOW_MS,
        trends: trends
    };
}

function buildTrendSummaryList(context) {
    return Object.keys(METRIC_DEFINITIONS).map(function(metricKey) {
        var definition = METRIC_DEFINITIONS[metricKey];
        var trend = context.trends[metricKey];
        var summary;

        if (!trend || !trend.count) {
            summary = '暂无足够历史样本';
        } else {
            summary = '均值 ' + trend.average + definition.unit +
                '，范围 ' + trend.min + '-' + trend.max + definition.unit +
                '，连续异常 ' + trend.abnormalStreak + ' 次';
        }

        return {
            key: metricKey,
            title: definition.title,
            summary: summary
        };
    });
}

function buildRiskSummaryList(riskSources) {
    if (!riskSources || !riskSources.length) {
        return [{
            key: 'none',
            title: '当前状态',
            reason: '本次未识别出明确风险来源。'
        }];
    }

    return riskSources.slice(0, 3).map(function(item) {
        return {
            key: item.key,
            title: item.categoryLabel + ' · ' + item.title,
            reason: item.reason
        };
    });
}

function buildOverviewCards(result) {
    var cards = result && result.overviewCards ? result.overviewCards : [];

    return cards.map(function(item) {
        return {
            key: item.key,
            title: item.title,
            scoreText: formatScoreValue(item.score),
            level: item.level
        };
    });
}

Page({
    data: {
        statusText: healthConstants.messages.needConnection,
        isConnected: false,
        isLoading: false,
        isAnalyzing: false,
        hasDeviceData: false,
        hasAIScore: false,
        healthData: EMPTY_HEALTH_DATA,
        healthScore: '--',
        scoreLabel: '等待健康评估',
        scoreClass: 'score-warning',
        scoreRingStyle: buildScoreRingStyle(0, '#f29b2b'),
        metrics: buildMetrics(EMPTY_HEALTH_DATA, false),
        adviceLines: [],
        responseTime: '',
        overviewCards: [],
        riskSummary: [],
        trendSummary: [],
        analysisSource: ''
    },

    onLoad: function() {
        this.pollingTimer = null;
        this.currentHealthDataHash = '';
        this.lastAIRequestAt = 0;
        this.healthHistory = [];
    },

    onShow: function() {
        this.loadDeviceData('on-show');
        this.startPolling();
    },

    onHide: function() {
        this.stopPolling();
    },

    onUnload: function() {
        this.stopPolling();
    },

    startPolling: function() {
        var that = this;

        if (this.pollingTimer) {
            return;
        }

        this.pollingTimer = setInterval(function() {
            if (tokenService.getStoredToken()) {
                that.loadDeviceData('timer');
            }
        }, healthConstants.pollingInterval);
    },

    stopPolling: function() {
        if (!this.pollingTimer) {
            return;
        }

        clearInterval(this.pollingTimer);
        this.pollingTimer = null;
    },

    refreshData: function() {
        this.loadDeviceData('user-refresh');
    },

    connectInMonitor: function() {
        wx.switchTab({
            url: '/pages/Huawei_IOT'
        });
    },

    resetAIResult: function(label, healthData) {
        this.setData({
            hasAIScore: false,
            healthScore: '--',
            scoreLabel: label || healthConstants.messages.waitingAI,
            scoreClass: 'score-warning',
            scoreRingStyle: buildScoreRingStyle(0, '#f29b2b'),
            adviceLines: [],
            responseTime: '',
            overviewCards: [],
            riskSummary: [],
            trendSummary: this.getTrendSummaryData(),
            analysisSource: '',
            metrics: buildMetrics(healthData || this.data.healthData, !!healthData || this.data.hasDeviceData, null)
        });
    },

    resetToDisconnected: function() {
        this.currentHealthDataHash = '';
        this.healthHistory = [];
        this.setData({
            statusText: healthConstants.messages.needConnection,
            isConnected: false,
            isLoading: false,
            isAnalyzing: false,
            hasDeviceData: false,
            hasAIScore: false,
            healthData: EMPTY_HEALTH_DATA,
            healthScore: '--',
            scoreLabel: '等待健康评估',
            scoreClass: 'score-warning',
            scoreRingStyle: buildScoreRingStyle(0, '#f29b2b'),
            metrics: buildMetrics(EMPTY_HEALTH_DATA, false),
            adviceLines: [],
            responseTime: '',
            overviewCards: [],
            riskSummary: [],
            trendSummary: [],
            analysisSource: ''
        });
    },

    addHealthHistory: function(healthData) {
        var now = Date.now();
        var nextHistory = this.healthHistory
            .filter(function(item) {
                return now - item.timestamp <= HISTORY_WINDOW_MS;
            })
            .concat([{
                timestamp: now,
                oxygenLevel: healthData.oxygenLevel,
                heartRate: healthData.heartRate,
                temperature: healthData.temperature,
                humidity: healthData.humidity
            }]);

        if (nextHistory.length > MAX_HISTORY_SIZE) {
            nextHistory = nextHistory.slice(nextHistory.length - MAX_HISTORY_SIZE);
        }

        this.healthHistory = nextHistory;
    },

    getAnalysisContext: function() {
        return buildHistoryContext(this.healthHistory);
    },

    getTrendSummaryData: function() {
        return buildTrendSummaryList(this.getAnalysisContext());
    },

    applyAnalysisResult: function(result, statusText, sourceLabel) {
        var scoreTone = getScoreTone(result.score);

        this.setData({
            statusText: statusText || healthConstants.messages.aiReady,
            hasAIScore: true,
            healthScore: formatScoreValue(result.score),
            scoreLabel: result.level || '健康评估',
            scoreClass: scoreTone.className,
            scoreRingStyle: buildScoreRingStyle(result.score, scoreTone.color),
            adviceLines: normalizeAdviceLines(result.adviceLines),
            responseTime: formatClock(new Date()),
            overviewCards: buildOverviewCards(result),
            riskSummary: buildRiskSummaryList(result.riskSources),
            trendSummary: buildTrendSummaryList(this.getAnalysisContext()),
            analysisSource: sourceLabel || '',
            metrics: buildMetrics(this.data.healthData, true, result)
        });
    },

    applyHealthData: function(statusData) {
        var healthData = {
            oxygenLevel: toPositiveNumber(statusData.oxyg),
            heartRate: toPositiveNumber(statusData.heart),
            temperature: toPositiveNumber(statusData.temp),
            humidity: toPositiveNumber(statusData.humi)
        };
        var hasDeviceData = hasAnyHealthData(healthData);
        var previousHash = this.currentHealthDataHash;
        var nextHash = hasDeviceData ? getHealthDataHash(healthData) : '';
        var shouldRequestAI = hasDeviceData && nextHash !== previousHash;

        if (!hasDeviceData) {
            this.currentHealthDataHash = '';
            this.healthHistory = [];

            if (!this.data.hasDeviceData &&
                this.data.isConnected &&
                this.data.statusText === healthConstants.messages.empty) {
                return;
            }

            this.setData({
                statusText: healthConstants.messages.empty,
                isConnected: true,
                hasDeviceData: false,
                hasAIScore: false,
                healthData: healthData,
                healthScore: '--',
                scoreLabel: '暂无数据',
                scoreClass: 'score-warning',
                scoreRingStyle: buildScoreRingStyle(0, '#f29b2b'),
                metrics: buildMetrics(healthData, false),
                adviceLines: [],
                responseTime: '',
                overviewCards: [],
                riskSummary: [],
                trendSummary: [],
                analysisSource: ''
            });

            return;
        }

        this.addHealthHistory(healthData);

        if (!shouldRequestAI && this.data.hasDeviceData && this.data.isConnected) {
            this.setData({
                healthData: cloneHealthData(healthData),
                trendSummary: this.getTrendSummaryData()
            });
            return;
        }

        this.currentHealthDataHash = nextHash;

        this.setData({
            statusText: healthConstants.messages.waitingAI,
            isConnected: true,
            hasDeviceData: true,
            healthData: cloneHealthData(healthData),
            metrics: buildMetrics(healthData, true),
            trendSummary: this.getTrendSummaryData()
        });

        if (shouldRequestAI) {
            this.resetAIResult(healthConstants.messages.waitingAI, healthData);
            this.requestAIHealthScore('auto');
        }
    },

    loadDeviceData: function(source) {
        var that = this;
        var token = tokenService.getStoredToken();
        var showLoading = source === 'user-refresh' || (source !== 'timer' && !this.data.hasDeviceData);
        var showLoadingStatus = source !== 'timer' && !this.data.hasDeviceData;
        var loadingData = {};

        if (!token) {
            this.resetToDisconnected();
            return;
        }

        if (!this.data.isConnected) {
            loadingData.isConnected = true;
        }

        if (showLoading) {
            loadingData.isLoading = true;
        }

        if (showLoadingStatus) {
            loadingData.statusText = healthConstants.messages.loading;
        }

        if (Object.keys(loadingData).length) {
            this.setData(loadingData);
        }

        deviceShadowService.requestDeviceShadow({
            success: function(properties) {
                var statusData = deviceShadowService.mapPropertiesToStatus(properties);

                that.applyHealthData(statusData);
            },
            fail: function(err) {
                if (source !== 'timer' || !that.data.hasDeviceData) {
                    that.setData({
                        statusText: err.message || healthConstants.messages.failed,
                        isConnected: !!tokenService.getStoredToken(),
                        hasDeviceData: false,
                        hasAIScore: false,
                        metrics: buildMetrics(EMPTY_HEALTH_DATA, false)
                    });
                }

                if (source === 'user-refresh') {
                    wx.showToast({
                        title: healthConstants.messages.failed,
                        icon: 'none',
                        duration: 1500
                    });
                }
            },
            complete: function() {
                if (showLoading) {
                    that.setData({
                        isLoading: false
                    });
                }
            }
        });
    },

    analyzeHealthData: function() {
        this.requestAIHealthScore('user-refresh');
    },

    requestAIHealthScore: function(source) {
        var that = this;
        var now = Date.now();
        var analysisContext;

        if (!this.data.hasDeviceData || this.data.isAnalyzing) {
            return;
        }

        if (source !== 'user-refresh' && now - this.lastAIRequestAt < AI_COOLDOWN) {
            return;
        }

        this.lastAIRequestAt = now;
        analysisContext = this.getAnalysisContext();

        this.setData({
            isAnalyzing: true,
            statusText: healthConstants.messages.aiScoring,
            trendSummary: buildTrendSummaryList(analysisContext)
        });

        aiHealthService.requestAIHealthScore(this.data.healthData, {
            analysisContext: analysisContext,
            success: function(result) {
                that.applyAnalysisResult(result, healthConstants.messages.aiReady, 'AI 综合评估');
            },
            fail: function(err) {
                var fallbackResult = aiHealthService.buildLocalScore(that.data.healthData, analysisContext);

                that.applyAnalysisResult(
                    fallbackResult,
                    err.message || healthConstants.messages.aiFallback,
                    '本地规则评估'
                );

                if (source === 'user-refresh') {
                    wx.showToast({
                        title: getToastTitle(err.message, healthConstants.messages.aiFallback),
                        icon: 'none',
                        duration: 1800
                    });
                }
            },
            complete: function() {
                that.setData({
                    isAnalyzing: false
                });
            }
        });
    }
});
