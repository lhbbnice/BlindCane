#ifndef __MAX30102_H
#define __MAX30102_H

#include "stm32f10x.h"
#include "Delay.h"

// MAX30102 I2C地址
#define MAX30102_ADDRESS        0xAE

// 寄存器地址定义
#define MAX30102_INT_STATUS     0x00    // 中断状态寄存器
#define MAX30102_INT_ENABLE     0x02    // 中断使能寄存器
#define MAX30102_FIFO_WR_PTR    0x04    // FIFO写指针
#define MAX30102_FIFO_RD_PTR    0x06    // FIFO读指针
#define MAX30102_FIFO_DATA      0x07    // FIFO数据寄存器
#define MAX30102_FIFO_CONFIG    0x08    // FIFO配置寄存器
#define MAX30102_MODE_CONFIG    0x09    // 模式配置寄存器
#define MAX30102_SPO2_CONFIG    0x0A    // SPO2配置寄存器
#define MAX30102_LED1_PA        0x0C    // LED1脉冲幅度
#define MAX30102_LED2_PA        0x0D    // LED2脉冲幅度
#define MAX30102_PILOT_PA       0x10    // 指示LED脉冲幅度
#define MAX30102_MULTI_LED_CTRL 0x11    // 多LED控制寄存器
#define MAX30102_TEMP_INTR      0x1F    // 温度中断
#define MAX30102_TEMP_FRAC      0x20    // 温度小数部分
#define MAX30102_TEMP_CONFIG    0x21    // 温度配置
#define MAX30102_PROX_INT_THR   0x30    // 接近中断阈值
#define MAX30102_REV_ID         0xFE    // 版本ID
#define MAX30102_PART_ID        0xFF    // 部件ID

// 模式配置位
#define MAX30102_MODE_HR        0x02    // 仅心率模式
#define MAX30102_MODE_SPO2      0x03    // 血氧模式
#define MAX30102_MODE_MULTI     0x07    // 多LED模式

// 中断使能位
#define MAX30102_INT_A_FULL     0x80    // FIFO满中断
#define MAX30102_INT_PPG_RDY    0x40    // PPG数据就绪中断
#define MAX30102_INT_ALC_OVF    0x20    // 环境光消除溢出中断
#define MAX30102_INT_PROX       0x10    // 接近中断
#define MAX30102_INT_PWR_RDY    0x01    // 电源就绪中断

// 数据结构
typedef struct {
    uint8_t heart_rate;         // 心率 (BPM)
    uint8_t blood_oxygen;       // 血氧饱和度 (%)
    uint32_t ir_data;           // 红外光数据
    uint32_t red_data;          // 红光数据
} MAX30102_Data;

// 函数声明
void MAX30102_Init(void);
void MAX30102_ReadData(MAX30102_Data *data);
void MAX30102_GetHeartRateSpO2(MAX30102_Data *data);
uint8_t MAX30102_WriteReg(uint8_t reg, uint8_t val);
uint8_t MAX30102_ReadReg(uint8_t reg);

#endif
