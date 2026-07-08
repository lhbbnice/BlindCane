module.exports = {
    pollingInterval: 5000,
    messages: {
        needConnection: '未连接设备，请先在监护页连接设备',
        loading: '正在读取设备健康数据',
        ready: '健康数据已更新',
        waitingAI: '等待健康评估',
        aiScoring: '正在生成健康评估',
        aiReady: '健康评估已生成',
        aiFailed: '健康评估失败',
        aiFallback: 'AI 服务暂不可用，已切换为本地评估',
        empty: '暂无有效健康数据',
        failed: '健康数据读取失败'
    },
    metrics: [
        {
            key: 'oxygenLevel',
            title: '血氧饱和度',
            unit: '%',
            color: 'linear-gradient(90deg, #2196f3, #03a9f4, #00bcd4)'
        },
        {
            key: 'heartRate',
            title: '心率',
            unit: '次/分',
            color: 'linear-gradient(90deg, #ef5350, #ff7043, #ffb74d)'
        },
        {
            key: 'temperature',
            title: '环境温度',
            unit: '℃',
            color: 'linear-gradient(90deg, #f29b2b, #ffb300, #ffd54f)'
        },
        {
            key: 'humidity',
            title: '环境湿度',
            unit: '%',
            color: 'linear-gradient(90deg, #3ecf8e, #66bb6a, #9ccc65)'
        }
    ]
};
