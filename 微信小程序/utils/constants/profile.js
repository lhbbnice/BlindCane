module.exports = {
    profileHeader: {
        avatarText: '👤',
        name: '导盲杖用户',
        badgeText: '设备已绑定'
    },
    menuGroups: [{
        id: 'device',
        items: [{
            label: '设备名称',
            value: '导盲杖 V1'
        }, {
            label: '设备 ID',
            value: 'IoTDA 设备'
        }, {
            label: '数据刷新',
            value: '每 5 秒'
        }]
    }, {
        id: 'platform',
        items: [{
            label: '云平台',
            value: '华为云 IoT'
        }, {
            label: '区域',
            value: '华北-北京四'
        }]
    }, {
        id: 'about',
        items: [{
            label: '关于',
            value: '导盲杖小程序'
        }, {
            label: '版本',
            value: '1.0.0'
        }]
    }]
};
