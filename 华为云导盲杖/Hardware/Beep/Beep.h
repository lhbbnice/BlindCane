#ifndef __BEEP_H
#define __BEEP_H

#include "stm32f10x.h"

// 蜂鸣器引脚定义 PB6
#define BEEP_PIN    GPIO_Pin_6
#define BEEP_PORT   GPIOB

void Beep_Init(void);
void Beep_On(void);
void Beep_Off(void);
void Beep_Toggle(void);

#endif
