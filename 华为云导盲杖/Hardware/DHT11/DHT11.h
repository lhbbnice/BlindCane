#ifndef __DHT11_H
#define __DHT11_H

#include "stm32f10x.h"
#include "Delay.h"

// DHT11引脚定义
#define DHT11_PIN             GPIO_Pin_14
#define DHT11_PORT           GPIOB

// 数据结构
typedef struct {
    uint8_t temperature;      // 温度 (℃)
    uint8_t humidity;        // 湿度 (%)
} DHT11_Data;

// 函数声明
void DHT11_Init(void);
uint8_t DHT11_ReadData(DHT11_Data *data);

#endif
