#include "stm32f10x.h"
#include "MPU6050.h"
#include "Delay.h"
#include <math.h>

// 跌倒检测阈值
#define FALL_ANGLE_THRESHOLD    60.0f    // 角度阈值（°）
#define FALL_ACCEL_THRESHOLD    2.5f     // 加速度幅值阈值（g）

// MPU6050 I2C引脚定义（PA4=SCL, PA5=SDA）
#define MPU6050_SCL_PIN      GPIO_Pin_4
#define MPU6050_SDA_PIN      GPIO_Pin_5
#define MPU6050_I2C_PORT     GPIOA

/**
  * 函    数：I2C延时函数
  * 参    数：无
  * 返 回 值：无
  */
static void I2C_Delay(void)
{
    uint8_t i = 20;
    while(i--)
    {
        __NOP();
    }
}

/**
  * 函    数：MPU6050 I2C引脚初始化
  * 参    数：无
  * 返 回 值：无
  */
static void MPU6050_I2C_Init(void)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    
    RCC_APB2PeriphClockCmd(RCC_APB2Periph_GPIOA, ENABLE);
    
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_Out_OD;
    GPIO_InitStructure.GPIO_Pin = MPU6050_SCL_PIN | MPU6050_SDA_PIN;
    GPIO_InitStructure.GPIO_Speed = GPIO_Speed_50MHz;
    GPIO_Init(MPU6050_I2C_PORT, &GPIO_InitStructure);
    
    GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN | MPU6050_SDA_PIN);
}

/**
  * 函    数：I2C起始信号
  */
static void I2C_Start(void)
{
    GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
    I2C_Delay();
    GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
    I2C_Delay();
    GPIO_ResetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
    I2C_Delay();
    GPIO_ResetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
    I2C_Delay();
}

/**
  * 函    数：I2C停止信号
  */
static void I2C_Stop(void)
{
    GPIO_ResetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
    I2C_Delay();
    GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
    I2C_Delay();
    GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
    I2C_Delay();
}

/**
  * 函    数：I2C等待从机应答
  * 返 回 值：0=应答，1=非应答
  */
static uint8_t I2C_WaitAck(void)
{
    uint8_t ack_timeout = 100;
    
    GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
    I2C_Delay();
    GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
    I2C_Delay();
    
    while(GPIO_ReadInputDataBit(MPU6050_I2C_PORT, MPU6050_SDA_PIN))
    {
        ack_timeout--;
        if(ack_timeout == 0)
        {
            GPIO_ResetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
            I2C_Stop();
            return 1;
        }
    }
    
    GPIO_ResetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
    I2C_Delay();
    return 0;
}

/**
  * 函    数：I2C发送一个字节
  */
static void I2C_SendByte(uint8_t data)
{
    uint8_t i;
    
    for(i = 0; i < 8; i++)
    {
        if(data & 0x80)
            GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
        else
            GPIO_ResetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
        I2C_Delay();
        
        GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
        I2C_Delay();
        GPIO_ResetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
        I2C_Delay();
        
        data <<= 1;
    }
    
    GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
}

/**
  * 函    数：I2C读取一个字节
  */
static uint8_t I2C_ReadByte(uint8_t ack)
{
    uint8_t i, data = 0;
    
    GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
    I2C_Delay();
    
    for(i = 0; i < 8; i++)
    {
        data <<= 1;
        
        GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
        I2C_Delay();
        
        if(GPIO_ReadInputDataBit(MPU6050_I2C_PORT, MPU6050_SDA_PIN))
            data |= 0x01;
        
        GPIO_ResetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
        I2C_Delay();
    }
    
    // 发送应答
    if(ack)
        GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
    else
        GPIO_ResetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
    I2C_Delay();
    
    GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
    I2C_Delay();
    GPIO_ResetBits(MPU6050_I2C_PORT, MPU6050_SCL_PIN);
    I2C_Delay();
    
    GPIO_SetBits(MPU6050_I2C_PORT, MPU6050_SDA_PIN);
    
    return data;
}

/**
  * 函    数：向MPU6050写入一个寄存器
  */
static uint8_t MPU6050_WriteReg(uint8_t reg, uint8_t data)
{
    I2C_Start();
    I2C_SendByte(MPU6050_ADDR);
    if(I2C_WaitAck())
    {
        I2C_Stop();
        return 1;
    }
    
    I2C_SendByte(reg);
    if(I2C_WaitAck())
    {
        I2C_Stop();
        return 2;
    }
    
    I2C_SendByte(data);
    if(I2C_WaitAck())
    {
        I2C_Stop();
        return 3;
    }
    
    I2C_Stop();
    Delay_us(10);
    return 0;
}

/**
  * 函    数：从MPU6050读取一个字节
  */
static uint8_t MPU6050_ReadByte(uint8_t reg)
{
    uint8_t data;
    
    I2C_Start();
    I2C_SendByte(MPU6050_ADDR);
    if(I2C_WaitAck())
    {
        I2C_Stop();
        return 0xFF;
    }
    
    I2C_SendByte(reg);
    if(I2C_WaitAck())
    {
        I2C_Stop();
        return 0xFF;
    }
    
    I2C_Start();
    I2C_SendByte(MPU6050_ADDR | 0x01);
    if(I2C_WaitAck())
    {
        I2C_Stop();
        return 0xFF;
    }
    
    data = I2C_ReadByte(1);  // 发送非应答
    
    I2C_Stop();
    return data;
}

/**
  * 函    数：MPU6050初始化
  */
void MPU6050_Init(void)
{
    MPU6050_I2C_Init();
    Delay_ms(200);
    
    // 复位MPU6050
    MPU6050_WriteReg(MPU6050_PWR_MGMT_1, 0x80);
    Delay_ms(200);
    
    // 解除休眠
    MPU6050_WriteReg(MPU6050_PWR_MGMT_1, 0x00);
    Delay_ms(100);
    
    // 采样率（1KHz / (7+1) = 125Hz）
    MPU6050_WriteReg(MPU6050_SMPLRT_DIV, 0x07);
    Delay_ms(10);
    
    // 数字低通滤波器（44Hz）
    MPU6050_WriteReg(MPU6050_CONFIG, 0x06);
    Delay_ms(10);
    
    // 陀螺仪量程±500°/s
    MPU6050_WriteReg(MPU6050_GYRO_CONFIG, 0x08);
    Delay_ms(10);
    
    // 加速度计量程±4g
    MPU6050_WriteReg(MPU6050_ACCEL_CONFIG, 0x08);
    Delay_ms(10);
}

/**
  * 函    数：读取MPU6050器件ID
  */
uint8_t MPU6050_ReadID(void)
{
    return MPU6050_ReadByte(MPU6050_WHO_AM_I);
}

/**
  * 函    数：读取MPU6050加速度和陀螺仪数据
  *     计算姿态角（Pitch俯仰、Roll横滚）和跌倒检测
  */
void MPU6050_ReadData(MPU6050_Data *data)
{
    uint8_t buf[14];
    uint8_t i;
    float ax, ay, az;
    
    // 逐个寄存器读取（更稳定）
    for(i = 0; i < 14; i++)
    {
        buf[i] = MPU6050_ReadByte(MPU6050_ACCEL_XOUT_H + i);
    }
    
    // 合成16位数据
    data->accel_x = (int16_t)((buf[0] << 8) | buf[1]);
    data->accel_y = (int16_t)((buf[2] << 8) | buf[3]);
    data->accel_z = (int16_t)((buf[4] << 8) | buf[5]);
    
    data->gyro_x = (int16_t)((buf[8] << 8) | buf[9]);
    data->gyro_y = (int16_t)((buf[10] << 8) | buf[11]);
    data->gyro_z = (int16_t)((buf[12] << 8) | buf[13]);
    
    // 转换为实际物理量（g）
    ax = (float)data->accel_x / 8192.0f;
    ay = (float)data->accel_y / 8192.0f;
    az = (float)data->accel_z / 8192.0f;
    
    data->accel_x_f = ax;
    data->accel_y_f = ay;
    data->accel_z_f = az;
    
    data->gyro_x_f = (float)data->gyro_x / 65.5f;
    data->gyro_y_f = (float)data->gyro_y / 65.5f;
    data->gyro_z_f = (float)data->gyro_z / 65.5f;
    
    // 计算加速度合向量幅值
    data->accel_mag = sqrtf(ax * ax + ay * ay + az * az);
    
    // 计算姿态角（传感器Y轴沿导盲杖方向安装，Y朝上为直立）
    // Pitch：导盲杖前后倾斜角（绕X轴，YZ平面）
    //   atan2(az, ay) — 直立时az≈0,ay≈1g → Pitch≈0°
    //                   前倾时az增大 → Pitch增大
    data->pitch = atan2f(az, ay) * 57.29578f;
    
    // Roll：导盲杖左右倾斜角（绕Z轴，XY平面）
    //   atan2(ax, ay) — 直立时ax≈0,ay≈1g → Roll≈0°
    //                   侧倾时ax增大 → Roll增大
    data->roll  = atan2f(ax, ay) * 57.29578f;
    
    // 导盲杖偏离竖直方向的总倾斜角（以Y轴为参考）
    //   upright: |ay|≈mag → tilt≈0°; horizontal: |ay|≈0 → tilt≈90°
    data->tilt = acosf(fabsf(ay) / data->accel_mag) * 57.29578f;
    
    // 跌倒检测
    // 条件1：导盲杖倾斜角 > 60°（接近水平/倒地）
    // 条件2：加速度幅值 > 2.5g（发生冲击）
    if((data->tilt > FALL_ANGLE_THRESHOLD) ||
       (data->accel_mag > FALL_ACCEL_THRESHOLD))
    {
        data->fall = 1;
    }
    else
    {
        data->fall = 0;
    }
}
