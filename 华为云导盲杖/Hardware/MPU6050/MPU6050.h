#ifndef __MPU6050_H
#define __MPU6050_H

#include "stm32f10x.h"

// MPU6050 I2C地址（AD0引脚接地）
#define MPU6050_ADDR         0xD0

// MPU6050寄存器地址
#define MPU6050_PWR_MGMT_1   0x6B    // 电源管理1
#define MPU6050_PWR_MGMT_2   0x6C    // 电源管理2
#define MPU6050_SMPLRT_DIV   0x19    // 采样率分频
#define MPU6050_CONFIG       0x1A    // 配置寄存器
#define MPU6050_GYRO_CONFIG  0x1B    // 陀螺仪配置
#define MPU6050_ACCEL_CONFIG 0x1C    // 加速度计配置
#define MPU6050_INT_ENABLE   0x38    // 中断使能
#define MPU6050_INT_STATUS   0x3A    // 中断状态
#define MPU6050_ACCEL_XOUT_H 0x3B    // 加速度计X轴高字节
#define MPU6050_ACCEL_XOUT_L 0x3C    // 加速度计X轴低字节
#define MPU6050_ACCEL_YOUT_H 0x3D    // 加速度计Y轴高字节
#define MPU6050_ACCEL_YOUT_L 0x3E    // 加速度计Y轴低字节
#define MPU6050_ACCEL_ZOUT_H 0x3F    // 加速度计Z轴高字节
#define MPU6050_ACCEL_ZOUT_L 0x40    // 加速度计Z轴低字节
#define MPU6050_GYRO_XOUT_H   0x43    // 陀螺仪X轴高字节
#define MPU6050_GYRO_XOUT_L   0x44    // 陀螺仪X轴低字节
#define MPU6050_GYRO_YOUT_H   0x45    // 陀螺仪Y轴高字节
#define MPU6050_GYRO_YOUT_L   0x46    // 陀螺仪Y轴低字节
#define MPU6050_GYRO_ZOUT_H   0x47    // 陀螺仪Z轴高字节
#define MPU6050_GYRO_ZOUT_L   0x48    // 陀螺仪Z轴低字节
#define MPU6050_WHO_AM_I      0x75    // 器件ID

// MPU6050数据结构
typedef struct
{
    int16_t accel_x;      // 加速度X
    int16_t accel_y;      // 加速度Y
    int16_t accel_z;      // 加速度Z
    int16_t gyro_x;       // 陀螺仪X
    int16_t gyro_y;       // 陀螺仪Y
    int16_t gyro_z;       // 陀螺仪Z
    float accel_x_f;      // 加速度X（浮点，g）
    float accel_y_f;      // 加速度Y（浮点，g）
    float accel_z_f;      // 加速度Z（浮点，g）
    float gyro_x_f;       // 陀螺仪X（浮点，°/s）
    float gyro_y_f;       // 陀螺仪Y（浮点，°/s）
    float gyro_z_f;       // 陀螺仪Z（浮点，°/s）
    float pitch;          // 俯仰角（°）前后倾斜
    float roll;           // 横滚角（°）左右倾斜
    float tilt;           // 偏离竖直方向总倾斜角（°）
    float accel_mag;      // 加速度合向量幅值（g）
    uint8_t fall;         // 跌倒标志 0=正常 1=跌倒
} MPU6050_Data;

// 函数声明
void MPU6050_Init(void);
uint8_t MPU6050_ReadID(void);
void MPU6050_ReadData(MPU6050_Data *data);

#endif
