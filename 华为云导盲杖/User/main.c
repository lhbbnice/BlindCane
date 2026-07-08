#include "stm32f10x.h"                  // Device header
#include "Delay.h"
#include "usart.h"
#include "../Hardware/MAX30102/MAX30102.h"
#include "../Hardware/HC_SR04/HC_SR04.h"
#include "../Hardware/DHT11/DHT11.h"
#include "../Hardware/GPS/GPS.h"
#include "../Hardware/OLED/OLED.h"
//#include "../Hardware/Key/Key.h"
#include "../Hardware/Beep/Beep.h"
#include "../Hardware/Time2/Time2.h"
#include "../Hardware/MPU6050/MPU6050.h"
#include <stdio.h>
#include <string.h>

// 传感器数据结构
MAX30102_Data max30102_data;
DHT11_Data dht11_data;
GPS_Data gps_data;
MPU6050_Data mpu6050_data;
float distance_cm;

// 按键控制变量（传感器也能改变最终输出值）
uint8_t alarm_key = 0;      // KEY1切换
uint8_t fall_key = 0;       // KEY2切换
uint8_t alarm = 0;          // 最终报警值 = alarm_key || 传感器障碍
uint8_t fall  = 0;          // 最终跌倒值 = fall_key || MPU6050检测
uint8_t alarm_prev = 0;     // 上一次alarm值（用于边沿检测）
uint8_t fall_prev  = 0;     // 上一次fall值（用于边沿检测）

int main(void)
{
    char oled_str[32];
    char mqtt_payload[256];
    u32 loop_count = 0;

    // 初始化串口
    Usart1_Init(115200);
    Usart2_Init(115200);

//    printf("\r\n========================================\r\n");
//    printf("  Blind Cane System v2\r\n");
//    printf("========================================\r\n");

    // 初始化传感器
//    printf("Initializing sensors...\r\n");
    MAX30102_Init();
    HC_SR04_Init();
    DHT11_Init();
    GPS_Init();
    OLED_Init();
    OLED_Clear();
    Beep_Init();
    Time2_Init();     // 定时器2扫描按键（中断中蜂鸣器响）
    MPU6050_Init();   // MPU6050初始化
//    printf("MPU6050 ID: 0x%02X\r\n", MPU6050_ReadID());
//    printf("All sensors initialized!\r\n");

    // 初始化4G模块
//    printf("\r\n=== Initializing 4G Module ===\r\n");
    AIR780E_Init();
    Delay_ms(500);

//    printf("Connecting to Huawei Cloud...\r\n");
    AIR780E_ConnectHuaweiCloud();
    Delay_ms(500);

//    printf("Subscribing to commands...\r\n");
    AIR780E_MQTT_Subscribe();
    Delay_ms(500);

//    printf("\r\n=== System Ready! ===\r\n");
//    printf("Loop started, watching for commands...\r\n\r\n");

    // 主循环
    while (1)
    {
        loop_count++;

        // 每秒打印一次心跳，证明程序在运行
        if(loop_count % 10 == 0)
        {
//            printf("[Heartbeat] Loop count: %lu\r\n", loop_count);
        }

        // 检查是否有MQTT命令消息
        if(Flag_mqtt_msg_received)
        {
//            printf("\r\n=== MQTT Command Received ===\r\n");
            // 打印接收到的数据
//            printf("RX[%d]: ", USART2_RX_STA);
            for(u16 i = 0; i < USART2_RX_STA; i++)
            {
//                if(USART2_RX_BUF[i] >= 32 && USART2_RX_BUF[i] <= 126)
//                    printf("%c", USART2_RX_BUF[i]);
//                else
//                    printf("[0x%02X]", USART2_RX_BUF[i]);
            }
//            printf("\r\n");
            
            // 解析消息
            AIR780E_MQTT_ParseMessage();
            
            // 清空标志和缓冲区
            Flag_mqtt_msg_received = 0;
            USART2_RX_STA = 0;
            memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));
            
//            printf("=== Command Processed ===\r\n\r\n");
        }

        // 读取传感器数据
        DHT11_ReadData(&dht11_data);
        distance_cm = HC_SR04_GetDistance();
        if(distance_cm <= 15)
		{
			printf("f");
		}
			
        MAX30102_ReadData(&max30102_data);
        GPS_ReadData(&gps_data);
        
        // 按键处理 —— 修改 key 变量，最终值由 key || 传感器 决定
        uint8_t key = Time2_Get_KeyNum();
        if(key == 1)
        {
            alarm_key = !alarm_key;
//            printf("KEY1: alarm_key=%d\r\n", alarm_key);
        }
        else if(key == 2)
        {
            fall_key = !fall_key;
//            printf("KEY2: fall_key=%d\r\n", fall_key);
        }
        else if(key == 3)
        {
            alarm_key = 0;
            fall_key = 0;
//            printf("KEY3: alarm_key=0 fall_key=0\r\n");
        }

        // 读取MPU6050数据
        MPU6050_ReadData(&mpu6050_data);
//        printf("Tilt=%.1f Pitch=%.1f Roll=%.1f Mag=%.2fg ",
//               mpu6050_data.tilt,
//               mpu6050_data.pitch,
//               mpu6050_data.roll,
//               mpu6050_data.accel_mag);
//        printf("Accel: X=%.2f Y=%.2f Z=%.2f  ",
//               mpu6050_data.accel_x_f,
//               mpu6050_data.accel_y_f,
//               mpu6050_data.accel_z_f);
//        printf("Gyro: X=%.1f Y=%.1f Z=%.1f",
//               mpu6050_data.gyro_x_f,
//               mpu6050_data.gyro_y_f,
//               mpu6050_data.gyro_z_f);
        
        // 传感器 和 按键 共同决定最终值（任一为1则输出1）
        alarm = alarm_key;                          // alarm_key || 障碍物（预留）
        fall  = fall_key || mpu6050_data.fall;      // fall_key || 倾角检测
//        printf(" alarm=%d fall=%d", alarm, fall);
        if(alarm && !alarm_prev) {printf("d");}   // 仅0→1时打印一次
        if(fall  && !fall_prev)  {printf("c");}
//        printf("\r\n");
        alarm_prev = alarm;
        fall_prev  = fall;

        // 每3秒上传一次数据到华为云（loop_count每500ms+1，6次=3秒）
        if(loop_count % 6 == 0)
        {
            sprintf(mqtt_payload, "{\\22services\\22:[{\\22service_id\\22:\\22fan_server\\22,\\22properties\\22:{\\22temp\\22:\\22%d\\22,\\22hump\\22:\\22%d\\22,\\22Longi\\22:\\22%.8f\\22,\\22Lati\\22:\\22%.8f\\22,\\22oxyg\\22:\\22%d\\22,\\22Heart\\22:\\22%d\\22,\\22alarm\\22:\\22%d\\22,\\22fall\\22:\\22%d\\22}}]}",
                    dht11_data.temperature,
                    dht11_data.humidity,
                    gps_data.longitude,
                    gps_data.latitude,
                    max30102_data.blood_oxygen,
                    max30102_data.heart_rate,
                    alarm,
                    fall);

            AIR780E_MQTT_Publish("$oc/devices/YOUR_IOTDA_DEVICE_ID/sys/properties/report", mqtt_payload);
        }

        // 更新OLED显示
        OLED_Clear();
        sprintf(oled_str, "H:%d O:%d", max30102_data.heart_rate, max30102_data.blood_oxygen);
        OLED_ShowString(1, 1, oled_str);
        sprintf(oled_str, "Lon:%.4f", gps_data.longitude);
        OLED_ShowString(2, 1, oled_str);
        sprintf(oled_str, "Lat:%.4f", gps_data.latitude);
        OLED_ShowString(3, 1, oled_str);
        if(distance_cm > 0)
            sprintf(oled_str, "Dist:%.1fcm", distance_cm);
        else
            sprintf(oled_str, "Dist:---cm");
        OLED_ShowString(4, 1, oled_str);

        Delay_ms(2000);
		
    }
}
