#ifndef __TIME2_H
#define __TIME2_H

#include "stm32f10x.h"

// 按键状态定义
#define KEY_PRESSED     0
#define KEY_RELEASED    1

// 按键引脚定义
#define KEY1_PIN    GPIO_Pin_0
#define KEY1_PORT   GPIOB

#define KEY2_PIN    GPIO_Pin_1
#define KEY2_PORT   GPIOB

#define KEY3_PIN    GPIO_Pin_7
#define KEY3_PORT   GPIOA

// 函数声明
void Time2_Init(void);
uint8_t Time2_Get_KeyNum(void);

#endif
