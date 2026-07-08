var MANUAL_COORDINATE = {
    latitude: 22.681125,
    longitude: 110.193414,
    label: '定位坐标'
};

var GUABANG_NAVIGATION_DESTINATION = {
    id: 'guabang_restaurant',
    title: '玉林师范学院(东校区)-挂榜食府',
    address: '广西壮族自治区玉林市玉州区育师路',
    latitude: 22.676254,
    longitude: 110.190825
};

var CAMPUS_LANDMARKS = [
    {
        id: 101,
        title: '综合实训楼',
        latitude: 22.678469,
        longitude: 110.197917
    },
    {
        id: 102,
        title: '博学楼',
        latitude: 22.679331,
        longitude: 110.198512
    },
    {
        id: 103,
        title: '物信实验楼BA栋',
        latitude: 22.676639,
        longitude: 110.197328
    },
    {
        id: 104,
        title: '生物实验楼BB栋',
        latitude: 22.676917,
        longitude: 110.197001
    },
    {
        id: 105,
        title: '格物楼',
        latitude: 22.676891,
        longitude: 110.197224
    },
    {
        id: 106,
        title: '办公楼',
        latitude: 22.676248,
        longitude: 110.198245
    },
    {
        id: 107,
        title: '文科楼',
        latitude: 22.675909,
        longitude: 110.195211
    },
    {
        id: 108,
        title: '图书馆',
        latitude: 22.675165,
        longitude: 110.192124
    },
    {
        id: 109,
        title: '孵化园',
        latitude: 22.679764,
        longitude: 110.193293
    },
    {
        id: 110,
        title: '桃园',
        latitude: 22.681901,
        longitude: 110.199879
    },
    {
        id: 111,
        title: '桂园',
        latitude: 22.672964,
        longitude: 110.193505
    },
    {
        id: 112,
        title: '崇德楼',
        latitude: 22.673883,
        longitude: 110.190021
    },
    {
        id: 113,
        title: '明德楼',
        latitude: 22.675042,
        longitude: 110.191299
    },
    {
        id: 114,
        title: '菜鸟驿站',
        latitude: 22.677825,
        longitude: 110.196856
    },
    {
        id: 115,
        title: '荔园16栋',
        latitude: 22.677672,
        longitude: 110.194535
    },
    {
        id: 116,
        title: '荔园15栋',
        latitude: 22.677364,
        longitude: 110.194553
    },
    {
        id: 117,
        title: '展示厅',
        latitude: 22.680382,
        longitude: 110.200434
    }
];

var REFERENCE_BUILDINGS = [];

module.exports = {
    CAMPUS_LANDMARKS: CAMPUS_LANDMARKS,
    GUABANG_NAVIGATION_DESTINATION: GUABANG_NAVIGATION_DESTINATION,
    MANUAL_COORDINATE: MANUAL_COORDINATE,
    NEARBY_LANDMARK_DISTANCE_LIMIT: 200,
    REFERENCE_BUILDINGS: REFERENCE_BUILDINGS,
    LIBRARY_LOCATION_ID: 108,
    USE_LIBRARY_LOCATION: false,
    locationSourceLabels: {
        device: '设备定位'
    },
    presetCoordinateText: MANUAL_COORDINATE.longitude + ',' + MANUAL_COORDINATE.latitude
};
