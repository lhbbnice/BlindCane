#ifndef __KEY_H
#define __KEY_H

#include "stm32f10x.h"

// 按键引脚定义
#define KEY1_PIN    GPIO_Pin_0
#define KEY1_PORT   GPIOB

#define KEY2_PIN    GPIO_Pin_1
#define KEY2_PORT   GPIOB

#define KEY3_PIN    GPIO_Pin_7
#define KEY3_PORT   GPIOA

#define KEY_PRESSED     0
#define KEY_RELEASED    1

void Key_Init(void);
uint8_t Key1_GetState(void);
uint8_t Key2_GetState(void);
uint8_t Key3_GetState(void);
uint8_t Key_Scan(void);

#endif
