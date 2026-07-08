#ifndef __HC_SR04_H
#define __HC_SR04_H

#include "stm32f10x.h"
#include "Delay.h"

// HC-SR04引脚定义
#define HC_TRIG_PIN          GPIO_Pin_11
#define HC_ECHO_PIN          GPIO_Pin_12
#define HC_PORT              GPIOA

// 函数声明
void HC_SR04_Init(void);
float HC_SR04_GetDistance(void);
uint32_t HC_SR04_ReadPulseWidth(void);

#endif
