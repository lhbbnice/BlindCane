#ifndef __GPS_H
#define __GPS_H

#include "stm32f10x.h"

// GPS数据结构
typedef struct
{
	float latitude;      // 纬度 (十进制格式)
	float longitude;     // 经度 (十进制格式)
	u8 fix_quality;      // 定位质量 (0=无定位, 1=GPS, 2=DGPS)
	u8 num_satellites;   // 卫星数量
	float altitude;      // 海拔高度 (米)
} GPS_Data;

// 默认经纬度值 (室内无法获取时使用)
#define DEFAULT_LATITUDE   22.68333767f    // 22°41.04026' (22 + 41.04026/60)
#define DEFAULT_LONGITUDE  110.18978f      // 110°11.33868' (110 + 11.33868/60)

// GPS初始化函数
void GPS_Init(void);

// GPS数据读取函数
// 返回值: 0=成功, 1=失败(使用默认值)
u8 GPS_ReadData(GPS_Data *gps_data);

// GPS数据解析函数 (在串口3中断中调用)
void GPS_ParseData(u8 data);

#endif
