#include "GPS.h"
#include <string.h>
#include <stdlib.h>

// GPS接收缓冲区
#define GPS_BUFFER_SIZE 256
static u8 GPS_RX_BUF[GPS_BUFFER_SIZE];
static u16 GPS_RX_STA = 0;  // 接收状态/计数器

// GPS数据结构
static GPS_Data gps_data;

// GPS初始化函数
void GPS_Init(void)
{
	// 初始化串口3，波特率9600 (GPS常用波特率)
	Usart3_Init(115200);
	
	// 清空接收缓冲区
	memset(GPS_RX_BUF, 0, GPS_BUFFER_SIZE);
	GPS_RX_STA = 0;
	
	// 设置默认经纬度
	gps_data.latitude = DEFAULT_LATITUDE;
	gps_data.longitude = DEFAULT_LONGITUDE;
	gps_data.fix_quality = 0;
	gps_data.num_satellites = 0;
	gps_data.altitude = 0;
}

// GPS数据解析函数 (在串口3中断中调用)
void GPS_ParseData(u8 data)
{
	// 将数据存入接收缓冲区
	if(GPS_RX_STA < GPS_BUFFER_SIZE - 1)
	{
		GPS_RX_BUF[GPS_RX_STA++] = data;
		GPS_RX_BUF[GPS_RX_STA] = '\0';
	}
	
	// 检测是否接收到完整的一行数据 (以\r\n结尾)
	if(GPS_RX_STA >= 2 && GPS_RX_BUF[GPS_RX_STA-2] == '\r' && GPS_RX_BUF[GPS_RX_STA-1] == '\n')
	{
		// 检测是否是$GNGGA语句
		if(strstr((char*)GPS_RX_BUF, "$GNGGA") != NULL)
		{
			// 解析GNGGA数据
			// 格式: $GNGGA,时间,纬度,N/S,经度,E/W,质量,卫星数,HDOP,高度,M,大地水准面高度,M,,校验和
			
			char *token;
			char temp_buf[GPS_BUFFER_SIZE];
			float temp_float;
			
			// 复制缓冲区用于解析
			strcpy(temp_buf, (char*)GPS_RX_BUF);
			
			// 跳过$GNGGA
			token = strtok(temp_buf, ",");
			token = strtok(NULL, ",");  // 时间(跳过)
			
			// 解析纬度 (格式: DDMM.MMMMM)
			token = strtok(NULL, ",");  // 纬度
			if(token != NULL)
			{
				float ddmm = atof(token);
				// 转换为十进制格式: DD + MM.MMMMM/60
				gps_data.latitude = (int)(ddmm / 100) + (ddmm - (int)(ddmm / 100) * 100) / 60.0f;
			}
			
			// 解析纬度方向 (N/S)
			token = strtok(NULL, ",");
			if(token != NULL && token[0] == 'S')
			{
				gps_data.latitude = -gps_data.latitude;  // 南纬为负
			}
			
			// 解析经度 (格式: DDDMM.MMMMM)
			token = strtok(NULL, ",");  // 经度
			if(token != NULL)
			{
				float dddmm = atof(token);
				// 转换为十进制格式: DDD + MM.MMMMM/60
				gps_data.longitude = (int)(dddmm / 100) + (dddmm - (int)(dddmm / 100) * 100) / 60.0f;
			}
			
			// 解析经度方向 (E/W)
			token = strtok(NULL, ",");
			if(token != NULL && token[0] == 'W')
			{
				gps_data.longitude = -gps_data.longitude;  // 西经为负
			}
			
			// 解析定位质量
			token = strtok(NULL, ",");  // 定位质量
			if(token != NULL)
			{
				gps_data.fix_quality = atoi(token);
			}
			
			// 解析卫星数量
			token = strtok(NULL, ",");  // 卫星数
			if(token != NULL)
			{
				gps_data.num_satellites = atoi(token);
			}
			
			// 跳过HDOP
			token = strtok(NULL, ",");
			
			// 解析海拔高度
			token = strtok(NULL, ",");  // 高度
			if(token != NULL)
			{
				gps_data.altitude = atof(token);
			}
		}
		
		// 清空接收缓冲区，准备接收下一行
		GPS_RX_STA = 0;
		memset(GPS_RX_BUF, 0, GPS_BUFFER_SIZE);
	}
}

// GPS数据读取函数
u8 GPS_ReadData(GPS_Data *gps_data_out)
{
	// 检查定位质量
	if(gps_data.fix_quality >= 1)
	{
		// 有有效定位数据
		*gps_data_out = gps_data;
		return 0;  // 成功
	}
	else
	{
		// 无有效定位，使用默认值
		gps_data_out->latitude = DEFAULT_LATITUDE;
		gps_data_out->longitude = DEFAULT_LONGITUDE;
		gps_data_out->fix_quality = 0;
		gps_data_out->num_satellites = 0;
		gps_data_out->altitude = 0;
		return 1;  // 失败(使用默认值)
	}
}
