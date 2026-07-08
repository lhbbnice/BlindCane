module.exports = {
    pollingInterval: 5000,
    messages: {
        initialStatus: '未连接设备',
        connected: '设备连接成功',
        shadowReady: '设备数据已更新',
        commandUnavailable: '请先连接设备并刷新数据',
        commandFailed: '命令下发失败',
        commandSuccessSuffix: '命令下发完成',
        commandFailSuffix: '命令下发失败'
    },
    uiText: {
        defaultStatus: '未连接设备',
        temperature: '温度',
        temperatureUnit: '℃',
        humidity: '湿度',
        heartRate: '心率',
        bloodOxygen: '血氧',
        deviceLocation: '设备位置',
        latitude: '纬度',
        longitude: '经度',
        connect: '连接设备',
        refresh: '刷新数据',
        reset: '复位设备',
        reboot: '重启设备'
    }
};
