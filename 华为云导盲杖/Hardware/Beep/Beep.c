#include "stm32f10x.h"
#include "Beep.h"

/**
  * 函    数：蜂鸣器初始化
  * 参    数：无
  * 返 回 值：无
  */
void Beep_Init(void)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    
    // 开启GPIOB时钟
    RCC_APB2PeriphClockCmd(RCC_APB2Periph_GPIOB, ENABLE);
    
    // PB6配置为推挽输出
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_Out_PP;
    GPIO_InitStructure.GPIO_Pin = BEEP_PIN;
    GPIO_InitStructure.GPIO_Speed = GPIO_Speed_50MHz;
    GPIO_Init(BEEP_PORT, &GPIO_InitStructure);
    
    // 默认关闭蜂鸣器（低电平）
    GPIO_ResetBits(BEEP_PORT, BEEP_PIN);
}

/**
  * 函    数：蜂鸣器开启
  * 参    数：无
  * 返 回 值：无
  */
void Beep_On(void)
{
    GPIO_SetBits(BEEP_PORT, BEEP_PIN);  // 高电平导通三极管
}

/**
  * 函    数：蜂鸣器关闭
  * 参    数：无
  * 返 回 值：无
  */
void Beep_Off(void)
{
    GPIO_ResetBits(BEEP_PORT, BEEP_PIN);  // 低电平关闭三极管
}

/**
  * 函    数：蜂鸣器状态翻转
  * 参    数：无
  * 返 回 值：无
  */
void Beep_Toggle(void)
{
    if(GPIO_ReadOutputDataBit(BEEP_PORT, BEEP_PIN) == 0)
    {
        GPIO_SetBits(BEEP_PORT, BEEP_PIN);
    }
    else
    {
        GPIO_ResetBits(BEEP_PORT, BEEP_PIN);
    }
}
