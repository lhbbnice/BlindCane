#include "HC_SR04.h"

// 设置Trig引脚为输出模式
static void HC_TRIG_Output_Mode(void)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    GPIO_InitStructure.GPIO_Pin = HC_TRIG_PIN;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_Out_PP;
    GPIO_InitStructure.GPIO_Speed = GPIO_Speed_50MHz;
    GPIO_Init(HC_PORT, &GPIO_InitStructure);
}

// 设置Echo引脚为输入模式
static void HC_ECHO_Input_Mode(void)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    GPIO_InitStructure.GPIO_Pin = HC_ECHO_PIN;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_IPU;
    GPIO_Init(HC_PORT, &GPIO_InitStructure);
}

// 读取Echo引脚电平
static uint8_t HC_ECHO_Read(void)
{
    return GPIO_ReadInputDataBit(HC_PORT, HC_ECHO_PIN);
}

// 设置Trig引脚电平
static void HC_TRIG_Set(uint8_t level)
{
    if(level)
        GPIO_SetBits(HC_PORT, HC_TRIG_PIN);
    else
        GPIO_ResetBits(HC_PORT, HC_TRIG_PIN);
}

// 读取Echo引脚高电平时间
uint32_t HC_SR04_ReadPulseWidth(void)
{
    uint32_t timeout = 50000;  // 超时时间约100ms
    uint32_t width = 0;
    
    // 等待Echo引脚变高（开始测量）
    while(!HC_ECHO_Read() && timeout > 0)
    {
        timeout--;
        Delay_us(2);
    }
    
    if(timeout == 0)
        return 0;
    
    timeout = 50000;  // 重置超时时间
    width = 0;
    
    // 等待Echo引脚变低（结束测量）
    while(HC_ECHO_Read() && timeout > 0)
    {
        width++;
        Delay_us(2);
        timeout--;
    }
    
    if(timeout == 0)
        return 0;
    
    // 返回高电平持续时间（单位：2us）
    return width * 2;
}

// 初始化HC-SR04
void HC_SR04_Init(void)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    
    // 使能GPIOA时钟
    RCC_APB2PeriphClockCmd(RCC_APB2Periph_GPIOA, ENABLE);
    
    // 配置Trig引脚为推挽输出
    HC_TRIG_Output_Mode();
    
    // 配置Echo引脚为上拉输入
    HC_ECHO_Input_Mode();
    
    // 初始状态：Trig为低电平
    HC_TRIG_Set(0);
    
    Delay_ms(100);  // 等待模块稳定
}

// 获取距离（单位：cm）
float HC_SR04_GetDistance(void)
{
    uint32_t pulse_width;
    float distance;
    
    // 发送触发信号（至少10us的高电平）
    HC_TRIG_Set(0);
    Delay_us(2);
    HC_TRIG_Set(1);
    Delay_us(15);
    HC_TRIG_Set(0);
    
    // 读取Echo高电平时间
    pulse_width = HC_SR04_ReadPulseWidth();
    
    if(pulse_width == 0)
        return 0;
    
    // 计算距离
    // 声速 = 344m/s = 0.0344cm/us
    // 距离 = (时间 * 速度) / 2
    distance = (float)pulse_width * 0.0344f / 2.0f;
    
    return distance;
}
