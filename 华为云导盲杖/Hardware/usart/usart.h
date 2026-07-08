#ifndef __USART_H
#define __USART_H

#include "stm32f10x.h"
#include <stdio.h>

// USART1 (PA9=TX, PA10=RX)
void Usart1_Init(u32 bound);
void Usart1_SendByte(u8 byte);
void Usart1_SendString(char *str);
u8 Usart1_Receive(void);

// USART2 (PA2=TX, PA3=RX) - 
void Usart2_Init(u32 bound);
void Usart2_SendByte(u8 byte);
void Usart2_SendString(char *str);
u8 Usart2_Receive(void);
void USART2_ReceiveHandler(void);  // USART2接收处理函数

// USART2接收缓冲区和状态
extern u8 USART2_RX_BUF[1024];
extern u8 USART2_RX_STA;
extern u8 Flag_usart2_receive_OK;
extern u8 Flag_usart2_receive_GT;
extern u8 Flag_usart2_receive_CONNECT;

// MQTT接收相关
extern u8 Flag_mqtt_msg_received;
extern u8 LED_Status;  // LED状态: 0=off, 1=on

// 下发命令参数
extern char cmd_dm[64];  // 存储dm参数的值

// AIR780E 4G模块初始化和控制函数
void AIR780E_Init(void);
u8 AIR780E_SendATCommand(char *cmd, u32 timeout_ms);
void AIR780E_WaitForOK(u32 timeout_ms);
void AIR780E_TestReceive(void);      // 测试接收函数
void AIR780E_TestBaudRates(void);     // 测试不同波特率
void AIR780E_Diagnose(void);         // 诊断模块状态

// 华为云MQTT连接函数
void AIR780E_ConnectHuaweiCloud(void);
void AIR780E_WaitForConnectOK(u32 timeout_ms);
void AIR780E_MQTT_Publish_Test(void);
void AIR780E_MQTT_Publish(char *topic, char *payload_json);
void AIR780E_MQTT_Publish_Simple(void);
void AIR780E_MQTT_Subscribe(void);
void AIR780E_MQTT_ParseMessage(void);
void AIR780E_MQTT_CommandResponse(void);
u8 AIR780E_CheckForMQTTCommand(void);

// USART3 (PB10=TX, PB11=RX)
void Usart3_Init(u32 bound);
void Usart3_SendByte(u8 byte);
void Usart3_SendString(char *str);
u8 Usart3_Receive(void);
void USART3_ReceiveHandler(void);  // USART3接收处理函数

// printf重定向
int fputc(int ch, FILE *f);

#endif