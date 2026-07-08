#include "stm32f10x.h"
#include "Key.h"
#include "Delay.h"
#include "Beep.h"

/**
  * 函    数：按键初始化
  * 参    数：无
  * 返 回 值：无
  */
void Key_Init(void)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    
    // 开启GPIOA和GPIOB时钟
    RCC_APB2PeriphClockCmd(RCC_APB2Periph_GPIOA | RCC_APB2Periph_GPIOB, ENABLE);
    
    // PB0(KEY1)、PB1(KEY2)配置为上拉输入
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_IPU;
    GPIO_InitStructure.GPIO_Pin = KEY1_PIN | KEY2_PIN;
    GPIO_Init(GPIOB, &GPIO_InitStructure);
    
    // PA7(KEY3)配置为上拉输入
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_IPU;
    GPIO_InitStructure.GPIO_Pin = KEY3_PIN;
    GPIO_Init(GPIOA, &GPIO_InitStructure);
}

/**
  * 函    数：获取KEY1状态
  * 参    数：无
  * 返 回 值：0=按下，1=释放
  */
uint8_t Key1_GetState(void)
{
    return GPIO_ReadInputDataBit(KEY1_PORT, KEY1_PIN);
}

/**
  * 函    数：获取KEY2状态
  * 参    数：无
  * 返 回 值：0=按下，1=释放
  */
uint8_t Key2_GetState(void)
{
    return GPIO_ReadInputDataBit(KEY2_PORT, KEY2_PIN);
}

/**
  * 函    数：获取KEY3状态
  * 参    数：无
  * 返 回 值：0=按下，1=释放
  */
uint8_t Key3_GetState(void)
{
    return GPIO_ReadInputDataBit(KEY3_PORT, KEY3_PIN);
}

/**
  * 函    数：按键扫描（带消抖，按下蜂鸣器响一下）
  * 参    数：无
  * 返 回 值：1=KEY1按下，2=KEY2按下，3=KEY3按下，0=无按键
  */
uint8_t Key_Scan(void)
{
    static uint8_t key1_last = 1;
    static uint8_t key2_last = 1;
    static uint8_t key3_last = 1;
    
    uint8_t key1_now = Key1_GetState();
    uint8_t key2_now = Key2_GetState();
    uint8_t key3_now = Key3_GetState();
    
    // KEY1: 下降沿检测（从释放到按下）
    if(key1_now == KEY_PRESSED && key1_last == KEY_RELEASED)
    {
        key1_last = key1_now;
        Beep_On();
        return 1;
    }
    key1_last = key1_now;
    
    // KEY2: 下降沿检测
    if(key2_now == KEY_PRESSED && key2_last == KEY_RELEASED)
    {
        key2_last = key2_now;
        Beep_On();
        return 2;
    }
    key2_last = key2_now;
    
    // KEY3: 下降沿检测
    if(key3_now == KEY_PRESSED && key3_last == KEY_RELEASED)
    {
        key3_last = key3_now;
        Beep_On();
        return 3;
    }
    key3_last = key3_now;
    
    return 0;
}
