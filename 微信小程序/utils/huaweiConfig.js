var projectId = 'YOUR_HUAWEI_CLOUD_PROJECT_ID';
var deviceId = 'YOUR_IOTDA_DEVICE_ID';
var iotHost = 'https://YOUR_IOTDA_ENDPOINT';

module.exports = {
    projectId: projectId,
    deviceId: deviceId,
    storageKeys: {
        token: 'token'
    },
    iam: {
        url: 'https://iam.cn-north-4.myhuaweicloud.com/v3/auth/tokens',
        users: ['YOUR_IAM_USERNAME'],
        password: 'YOUR_IAM_PASSWORD',
        domain: 'YOUR_IAM_DOMAIN',
        projectName: 'cn-north-4'
    },
    iot: {
        shadowUrl: iotHost + '/v5/iot/' + projectId + '/devices/' + deviceId + '/shadow',
        commandUrl: iotHost + '/v5/iot/' + projectId + '/devices/' + deviceId + '/commands',
        messageUrl: iotHost + '/v5/iot/' + projectId + '/devices/' + deviceId + '/messages',
        commandServiceId: 'fan_server'
    }
};
