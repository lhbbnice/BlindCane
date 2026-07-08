var zhipuConfig = require('./zhipuConfig');

var METRIC_DEFINITIONS = {
    oxygenLevel: {
        key: 'oxygenLevel',
        title: '血氧饱和度',
        shortTitle: '血氧',
        unit: '%',
        category: 'vital',
        weight: 0.4,
        idealMin: 95,
        idealMax: 100,
        warnMin: 90,
        warnMax: 100,
        referenceText: '95%-100%'
    },
    heartRate: {
        key: 'heartRate',
        title: '心率',
        shortTitle: '心率',
        unit: '次/分',
        category: 'vital',
        weight: 0.6,
        idealMin: 60,
        idealMax: 100,
        warnMin: 45,
        warnMax: 130,
        referenceText: '60-100 次/分'
    },
    temperature: {
        key: 'temperature',
        title: '环境温度',
        shortTitle: '温度',
        unit: '℃',
        category: 'environment',
        weight: 0.5,
        idealMin: 18,
        idealMax: 30,
        warnMin: 5,
        warnMax: 40,
        referenceText: '18℃-30℃'
    },
    humidity: {
        key: 'humidity',
        title: '环境湿度',
        shortTitle: '湿度',
        unit: '%',
        category: 'environment',
        weight: 0.5,
        idealMin: 40,
        idealMax: 70,
        warnMin: 20,
        warnMax: 90,
        referenceText: '40%-70%'
    }
};

var METRIC_ORDER = ['oxygenLevel', 'heartRate', 'temperature', 'humidity'];

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function toNumber(value) {
    var parsed = Number(value);

    return isFinite(parsed) ? parsed : 0;
}

function roundTo(value, digits) {
    var factor = Math.pow(10, digits || 0);

    return Math.round(value * factor) / factor;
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

function scoreRange(value, definition) {
    if (!value) {
        return 0;
    }

    if (value >= definition.idealMin && value <= definition.idealMax) {
        return 100;
    }

    if (value < definition.warnMin || value > definition.warnMax) {
        return 45;
    }

    if (value < definition.idealMin) {
        return 65 + Math.round(((value - definition.warnMin) / (definition.idealMin - definition.warnMin)) * 35);
    }

    return 65 + Math.round(((definition.warnMax - value) / (definition.warnMax - definition.idealMax)) * 35);
}

function formatMetricValue(value, unit) {
    if (!value) {
        return '未采集';
    }

    return unit === '次/分' ? value + ' ' + unit : value + unit;
}

function buildMetricSnapshot(healthData) {
    return {
        oxygenLevel: toNumber(healthData.oxygenLevel),
        heartRate: toNumber(healthData.heartRate),
        temperature: toNumber(healthData.temperature),
        humidity: toNumber(healthData.humidity)
    };
}

function buildMetricSummary(metrics) {
    return [
        '血氧 ' + formatMetricValue(metrics.oxygenLevel, '%'),
        '心率 ' + formatMetricValue(metrics.heartRate, '次/分'),
        '环境温度 ' + formatMetricValue(metrics.temperature, '℃'),
        '环境湿度 ' + formatMetricValue(metrics.humidity, '%')
    ].join('；');
}

function getDeviationDirection(value, definition) {
    if (!value) {
        return 'missing';
    }

    if (value < definition.idealMin) {
        return 'low';
    }

    if (value > definition.idealMax) {
        return 'high';
    }

    return 'normal';
}

function getSeverityByScore(score) {
    if (score >= 90) {
        return 'normal';
    }

    if (score >= 75) {
        return 'notice';
    }

    return 'warning';
}

function getSeverityLabel(severity) {
    if (severity === 'warning') {
        return '需优先关注';
    }

    if (severity === 'notice') {
        return '建议关注';
    }

    return '平稳';
}

function getCategoryLabel(category) {
    return category === 'vital' ? '生命体征' : '环境舒适度';
}

function buildTrendRecord(metricKey, context) {
    var trend = context && context.trends ? context.trends[metricKey] : null;

    return trend || {
        count: 0,
        average: 0,
        min: 0,
        max: 0,
        abnormalStreak: 0,
        direction: 'unknown'
    };
}

function describeTrend(trend, definition) {
    if (!trend || !trend.count) {
        return '暂无足够历史样本';
    }

    if (trend.abnormalStreak >= 3) {
        return '连续 ' + trend.abnormalStreak + ' 次偏离参考范围';
    }

    if (trend.direction === 'up' && trend.average > definition.idealMax) {
        return '近 1 分钟均值偏高且仍在上升';
    }

    if (trend.direction === 'down' && trend.average < definition.idealMin) {
        return '近 1 分钟均值偏低且仍在下降';
    }

    if (trend.direction === 'up') {
        return '近 1 分钟有上升趋势';
    }

    if (trend.direction === 'down') {
        return '近 1 分钟有下降趋势';
    }

    return '近 1 分钟波动不大';
}

function buildMetricDetails(metrics, context) {
    return METRIC_ORDER.map(function(metricKey) {
        var definition = METRIC_DEFINITIONS[metricKey];
        var value = metrics[metricKey];
        var score = scoreRange(value, definition);
        var direction = getDeviationDirection(value, definition);
        var trend = buildTrendRecord(metricKey, context);

        return {
            key: metricKey,
            title: definition.title,
            shortTitle: definition.shortTitle,
            unit: definition.unit,
            category: definition.category,
            categoryLabel: getCategoryLabel(definition.category),
            value: value,
            valueText: formatMetricValue(value, definition.unit),
            score: score,
            severity: getSeverityByScore(score),
            severityLabel: getSeverityLabel(getSeverityByScore(score)),
            direction: direction,
            directionText: direction === 'low' ? '偏低' : direction === 'high' ? '偏高' : direction === 'missing' ? '未采集' : '正常',
            referenceText: definition.referenceText,
            trend: trend,
            trendText: describeTrend(trend, definition)
        };
    });
}

function averageByWeight(items) {
    var weightedSum = 0;
    var totalWeight = 0;

    items.forEach(function(item) {
        if (!item.value) {
            return;
        }

        weightedSum += item.score * item.weight;
        totalWeight += item.weight;
    });

    if (!totalWeight) {
        return 0;
    }

    return Math.round(weightedSum / totalWeight);
}

function applyTrendPenalty(baseScore, items) {
    var penalty = 0;

    items.forEach(function(item) {
        if (item.trend.abnormalStreak >= 3) {
            penalty += item.category === 'vital' ? 8 : 4;
            return;
        }

        if (item.trend.abnormalStreak >= 2) {
            penalty += item.category === 'vital' ? 4 : 2;
            return;
        }

        if (item.direction === 'high' && item.trend.direction === 'up') {
            penalty += item.category === 'vital' ? 3 : 1;
            return;
        }

        if (item.direction === 'low' && item.trend.direction === 'down') {
            penalty += item.category === 'vital' ? 3 : 1;
        }
    });

    return clamp(baseScore - penalty, 0, 100);
}

function buildSectionScore(items, category) {
    var scopedItems = items.filter(function(item) {
        return item.category === category;
    }).map(function(item) {
        return {
            value: item.value,
            score: item.score,
            weight: METRIC_DEFINITIONS[item.key].weight
        };
    });

    return averageByWeight(scopedItems);
}

function levelFromScore(score) {
    if (score >= 85) {
        return '良好';
    }

    if (score >= 70) {
        return '需关注';
    }

    return '风险';
}

function buildAbnormalItems(items) {
    return items.filter(function(item) {
        return item.direction !== 'normal' && item.direction !== 'missing';
    }).map(function(item) {
        return {
            key: item.key,
            title: item.title,
            category: item.category,
            categoryLabel: item.categoryLabel,
            value: item.value,
            unit: item.unit,
            valueText: item.valueText,
            trend: item.directionText,
            severity: item.severity,
            referenceText: item.referenceText,
            trendText: item.trendText,
            reason: item.title + item.valueText + '，参考范围 ' + item.referenceText + '，当前' + item.directionText + '；' + item.trendText
        };
    });
}

function pickRiskSource(item) {
    var scoreGap = 100 - item.score;
    var baseReason = item.shortTitle + item.directionText;

    if (item.trend.abnormalStreak >= 3) {
        baseReason += '，且连续异常';
    } else if (item.trend.abnormalStreak >= 2) {
        baseReason += '，存在持续波动';
    } else if (item.trend.direction === 'up' && item.direction === 'high') {
        baseReason += '，近期仍在上升';
    } else if (item.trend.direction === 'down' && item.direction === 'low') {
        baseReason += '，近期仍在下降';
    }

    return {
        key: item.key,
        title: item.title,
        category: item.category,
        categoryLabel: item.categoryLabel,
        severity: item.severity,
        severityLabel: item.severityLabel,
        scoreGap: scoreGap,
        reason: baseReason
    };
}

function buildRiskSources(items) {
    return items
        .filter(function(item) {
            return item.direction !== 'normal' && item.direction !== 'missing';
        })
        .map(pickRiskSource)
        .sort(function(a, b) {
            return b.scoreGap - a.scoreGap;
        });
}

function buildCareAdvice(riskSources) {
    var firstRisk = riskSources[0];

    if (!firstRisk) {
        return '护理建议：当前生命体征与环境指标整体平稳，建议继续常规监测。';
    }

    if (firstRisk.key === 'oxygenLevel') {
        return '护理建议：优先让使用者暂停行走、保持平稳呼吸，并检查血氧采集位置是否松动。';
    }

    if (firstRisk.key === 'heartRate') {
        return '护理建议：建议先避免剧烈活动，结合使用者主观感受观察心率是否持续异常。';
    }

    if (firstRisk.key === 'temperature') {
        return '护理建议：建议及时调整所处环境温度，避免继续暴露在过冷或过热环境。';
    }

    return '护理建议：建议保持通风并调整环境湿度，必要时转移到更舒适的区域。';
}

function buildRiskSummaryText(riskSources) {
    if (!riskSources.length) {
        return '本次未识别出明确风险来源。';
    }

    return riskSources.slice(0, 3).map(function(item) {
        return item.categoryLabel + '中的' + item.title + '是主要扣分项，原因：' + item.reason;
    }).join('；');
}

function buildTrendSummaryLines(metricItems) {
    return metricItems.map(function(item) {
        return item.title + '：' + item.trendText;
    });
}

function buildProfessionalAdvice(result) {
    var abnormalItems = result.abnormalItems;
    var metrics = result.metrics;
    var riskSummary = buildRiskSummaryText(result.riskSources);
    var abnormalText = abnormalItems.length
        ? abnormalItems.map(function(item) {
            return item.reason;
        }).join('；')
        : '当前未发现明显异常指标。';

    return [
        '综合判断：本次综合健康评分为 ' + result.score + ' 分，等级为“' + result.level + '”。本结论仅基于设备采集数据提供监护参考，不替代医生诊断。',
        '指标解读：生命体征评分 ' + result.vitalScore + ' 分，环境舒适度评分 ' + result.environmentScore + ' 分。' + abnormalText,
        '风险来源：' + riskSummary,
        buildCareAdvice(result.riskSources)
    ];
}

function buildOverviewCards(result) {
    return [
        {
            key: 'vital',
            title: '生命体征',
            score: result.vitalScore,
            level: levelFromScore(result.vitalScore)
        },
        {
            key: 'environment',
            title: '环境舒适度',
            score: result.environmentScore,
            level: levelFromScore(result.environmentScore)
        }
    ];
}

function buildTrendPromptText(context) {
    if (!context || !context.trends) {
        return '暂无历史趋势数据。';
    }

    return METRIC_ORDER.map(function(metricKey) {
        var definition = METRIC_DEFINITIONS[metricKey];
        var trend = buildTrendRecord(metricKey, context);

        if (!trend.count) {
            return definition.title + '：暂无足够历史样本';
        }

        return definition.title + '：近 1 分钟均值 ' + roundTo(trend.average, 1) + definition.unit +
            '，最小值 ' + roundTo(trend.min, 1) + definition.unit +
            '，最大值 ' + roundTo(trend.max, 1) + definition.unit +
            '，连续异常次数 ' + trend.abnormalStreak +
            '，趋势 ' + (trend.direction === 'up' ? '上升' : trend.direction === 'down' ? '下降' : '平稳');
    }).join('；');
}

function buildLocalScore(healthData, analysisContext) {
    var metrics = buildMetricSnapshot(healthData || {});
    var metricItems = buildMetricDetails(metrics, analysisContext);
    var weightedItems = metricItems.map(function(item) {
        return {
            value: item.value,
            score: item.score,
            weight: item.category === 'vital'
                ? METRIC_DEFINITIONS[item.key].weight * 0.65
                : METRIC_DEFINITIONS[item.key].weight * 0.35,
            category: item.category,
            key: item.key,
            direction: item.direction,
            trend: item.trend
        };
    });
    var baseScore = averageByWeight(weightedItems);
    var score = applyTrendPenalty(baseScore, metricItems);
    var vitalScore = applyTrendPenalty(buildSectionScore(metricItems, 'vital'), metricItems.filter(function(item) {
        return item.category === 'vital';
    }));
    var environmentScore = applyTrendPenalty(buildSectionScore(metricItems, 'environment'), metricItems.filter(function(item) {
        return item.category === 'environment';
    }));
    var riskSources = buildRiskSources(metricItems);
    var abnormalItems = buildAbnormalItems(metricItems);
    var level = levelFromScore(score);
    var result;

    result = {
        score: score,
        level: level,
        vitalScore: vitalScore,
        environmentScore: environmentScore,
        metrics: metrics,
        metricItems: metricItems,
        abnormalItems: abnormalItems,
        riskSources: riskSources,
        trendLines: buildTrendSummaryLines(metricItems),
        overviewCards: buildOverviewCards({
            vitalScore: vitalScore,
            environmentScore: environmentScore
        })
    };

    result.adviceLines = buildProfessionalAdvice(result);
    result.raw = {
        local: true,
        healthData: healthData,
        analysisContext: analysisContext || null,
        componentScores: metricItems.reduce(function(accumulator, item) {
            accumulator[item.key] = item.score;
            return accumulator;
        }, {})
    };

    return result;
}

function getApiKey() {
    var storedKey = '';

    if (typeof wx !== 'undefined' && wx.getStorageSync) {
        storedKey = wx.getStorageSync(zhipuConfig.storageKey) || '';
    }

    return storedKey || zhipuConfig.apiKey || '';
}

function extractZhipuContent(res) {
    var choices = res && res.data && res.data.choices;
    var message = choices && choices[0] && choices[0].message;

    return message && message.content ? String(message.content) : '';
}

function stripJsonFence(content) {
    var text = String(content || '').replace(/^\s+|\s+$/g, '');
    var start;
    var end;

    if (text.indexOf('```') === 0) {
        text = text.replace(/^```[a-zA-Z]*\s*/, '').replace(/\s*```$/, '');
    }

    start = text.indexOf('{');
    end = text.lastIndexOf('}');

    if (start >= 0 && end > start) {
        text = text.slice(start, end + 1);
    }

    return text;
}

function parseZhipuResult(content) {
    var parsed = JSON.parse(stripJsonFence(content));

    return {
        score: clamp(Math.round(toNumber(parsed.score)), 0, 100),
        level: parsed.level || '',
        adviceLines: Array.isArray(parsed.adviceLines) ? parsed.adviceLines : []
    };
}

function normalizeZhipuResult(result, fallbackResult) {
    var level = result.level;
    var score = result.score;
    var adviceLines = result.adviceLines.filter(function(line) {
        return typeof line === 'string' && line.replace(/^\s+|\s+$/g, '');
    });

    if (level !== '良好' && level !== '需关注' && level !== '风险') {
        level = fallbackResult.level;
    }

    if (!score && score !== 0) {
        score = fallbackResult.score;
    }

    return {
        score: score,
        level: level,
        adviceLines: adviceLines.length >= 4 ? adviceLines.slice(0, 4) : fallbackResult.adviceLines,
        vitalScore: fallbackResult.vitalScore,
        environmentScore: fallbackResult.environmentScore,
        abnormalItems: fallbackResult.abnormalItems,
        riskSources: fallbackResult.riskSources,
        trendLines: fallbackResult.trendLines,
        overviewCards: fallbackResult.overviewCards,
        metrics: fallbackResult.metrics,
        metricItems: fallbackResult.metricItems,
        raw: {
            local: false,
            provider: 'zhipu',
            fallback: fallbackResult
        }
    };
}

function buildZhipuSystemPrompt() {
    return [
        '你是“智能导盲杖健康监测助手”，面向监护人输出健康风险提示。',
        '你只基于用户提供的设备数据进行辅助评估，不做疾病诊断，不输出确定性医学结论。',
        '重点区分“生命体征风险”和“环境舒适度风险”，不要把环境问题表述成病情结论。',
        '输出必须是合法 JSON，不要 Markdown，不要代码块，不要额外解释。',
        'JSON 结构：{"score":整数0到100,"level":"良好|需关注|风险","adviceLines":["综合判断：...","指标解读：...","风险来源：...","护理建议：..."]}',
        'adviceLines 必须刚好 4 条，分别以“综合判断：”“指标解读：”“风险来源：”“护理建议：”开头。',
        '语言要求：中文、专业、克制、简洁；必须说明本结论仅供监护参考，不替代医生诊断。'
    ].join('\n');
}

function buildZhipuHealthPrompt(healthData, localResult, analysisContext) {
    var metrics = buildMetricSnapshot(healthData || {});
    var componentScores = localResult.raw && localResult.raw.componentScores ? localResult.raw.componentScores : {};

    return [
        '请根据以下导盲杖设备健康数据生成健康评估 JSON。',
        '设备实时数据：' + buildMetricSummary(metrics),
        '最近 1 分钟趋势：' + buildTrendPromptText(analysisContext),
        '本地基线总分：' + localResult.score + '；生命体征评分：' + localResult.vitalScore + '；环境舒适度评分：' + localResult.environmentScore + '。',
        '分项基线：血氧 ' + (componentScores.oxygenLevel || 0) +
            '；心率 ' + (componentScores.heartRate || 0) +
            '；环境温度 ' + (componentScores.temperature || 0) +
            '；环境湿度 ' + (componentScores.humidity || 0) + '。',
        '主要风险来源：' + (localResult.riskSources.length ? localResult.riskSources.map(function(item) {
            return item.title + '（' + item.reason + '）';
        }).join('；') : '暂无明显风险来源。'),
        '如果只有环境温湿度异常且生命体征平稳，请保持结论克制，不要夸大风险。',
        '再次强调：只返回 JSON。'
    ].join('\n');
}

function requestAIHealthScore(healthData, options) {
    var analysisContext;
    var localResult;
    var apiKey;

    options = options || {};
    analysisContext = options.analysisContext || null;
    localResult = buildLocalScore(healthData || {}, analysisContext);
    apiKey = getApiKey();

    if (!apiKey) {
        if (options.fail) {
            options.fail(buildError('未配置智谱 AI API Key，无法生成 AI 健康评估'));
        }

        if (options.complete) {
            options.complete();
        }

        return;
    }

    wx.request({
        url: zhipuConfig.apiUrl,
        method: 'POST',
        header: {
            'content-type': 'application/json',
            Authorization: 'Bearer ' + apiKey
        },
        data: {
            model: zhipuConfig.model,
            messages: [
                {
                    role: 'system',
                    content: buildZhipuSystemPrompt()
                },
                {
                    role: 'user',
                    content: buildZhipuHealthPrompt(healthData, localResult, analysisContext)
                }
            ],
            temperature: zhipuConfig.temperature,
            max_tokens: zhipuConfig.maxTokens,
            stream: false
        },
        success: function(res) {
            var content;
            var aiResult;

            if (!res || res.statusCode < 200 || res.statusCode >= 300) {
                if (options.fail) {
                    options.fail(buildError('智谱 AI 健康评估请求失败', {
                        response: res
                    }));
                }
                return;
            }

            content = extractZhipuContent(res);

            if (!content) {
                if (options.fail) {
                    options.fail(buildError('智谱 AI 未返回评估内容', {
                        response: res
                    }));
                }
                return;
            }

            try {
                aiResult = normalizeZhipuResult(parseZhipuResult(content), localResult);
            } catch (error) {
                if (options.fail) {
                    options.fail(buildError('智谱 AI 返回格式解析失败', {
                        error: error,
                        content: content
                    }));
                }
                return;
            }

            if (options.success) {
                options.success(aiResult, res);
            }
        },
        fail: function(err) {
            if (options.fail) {
                options.fail(buildError('请求智谱 AI 接口失败', {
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
    requestAIHealthScore: requestAIHealthScore,
    buildLocalScore: buildLocalScore,
    getMetricDefinitions: function() {
        return METRIC_DEFINITIONS;
    }
};
