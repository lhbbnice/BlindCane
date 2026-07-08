#include "stm32f10x.h"
#include "Time2.h"
#include "../Beep/Beep.h"

static uint8_t key1_state = KEY_RELEASED;   // KEY1稳定状态
static uint8_t key2_state = KEY_RELEASED;   // KEY2稳定状态
static uint8_t key3_state = KEY_RELEASED;   // KEY3稳定状态
static uint8_t key_num = 0;            // 按键触发标志（1/2/3，0=无）
static uint8_t beep_count = 0;         // 蜂鸣器计时（10ms/次）

/**
  * 函    数：定时器2初始化（定时10ms扫描按键）
  * 参    数：无
  * 返 回 值：无
  * 注意事项：定时器2挂载在APB1总线，系统时钟72MHz
  */
void Time2_Init(void)
{
    // 开启GPIOA、GPIOB和定时器2时钟
    RCC_APB2PeriphClockCmd(RCC_APB2Periph_GPIOA | RCC_APB2Periph_GPIOB, ENABLE);
    RCC_APB1PeriphClockCmd(RCC_APB1Periph_TIM2, ENABLE);
    
    // 配置按键GPIO为上拉输入
    GPIO_InitTypeDef GPIO_InitStructure;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_IPU;
    GPIO_InitStructure.GPIO_Pin = KEY1_PIN | KEY2_PIN;
    GPIO_Init(GPIOB, &GPIO_InitStructure);
    
    GPIO_InitStructure.GPIO_Pin = KEY3_PIN;
    GPIO_Init(GPIOA, &GPIO_InitStructure);
    
    // 配置定时器2
    TIM_TimeBaseInitTypeDef TIM_TimeBaseInitStructure;
    // 预分频：72MHz / 7200 = 10KHz
    TIM_TimeBaseInitStructure.TIM_Prescaler = 7200 - 1;
    // 自动重装载值：100 → 10KHz / 100 = 100Hz = 10ms
    TIM_TimeBaseInitStructure.TIM_Period = 100 - 1;
    // 计数模式：向上计数
    TIM_TimeBaseInitStructure.TIM_CounterMode = TIM_CounterMode_Up;
    // 时钟分频：不分频
    TIM_TimeBaseInitStructure.TIM_ClockDivision = TIM_CKD_DIV1;
    TIM_TimeBaseInit(TIM2, &TIM_TimeBaseInitStructure);
    
    // 使能定时器2更新中断
    TIM_ITConfig(TIM2, TIM_IT_Update, ENABLE);
    
    // 配置NVIC优先级
    NVIC_InitTypeDef NVIC_InitStructure;
    NVIC_InitStructure.NVIC_IRQChannel = TIM2_IRQn;
    NVIC_InitStructure.NVIC_IRQChannelPreemptionPriority = 0;    // 抢占优先级0
    NVIC_InitStructure.NVIC_IRQChannelSubPriority = 0;           // 子优先级0
    NVIC_InitStructure.NVIC_IRQChannelCmd = ENABLE;
    NVIC_Init(&NVIC_InitStructure);
    
    // 开启定时器2
    TIM_Cmd(TIM2, ENABLE);
}

/**
  * 函    数：定时器2中断服务函数（每10ms触发一次）
  * 参    数：无
  * 返 回 值：无
  */
void TIM2_IRQHandler(void)
{
    static uint8_t key1_buf = KEY_RELEASED;
    static uint8_t key2_buf = KEY_RELEASED;
    static uint8_t key3_buf = KEY_RELEASED;
    
    // 检查是否为更新中断
    if(TIM_GetITStatus(TIM2, TIM_IT_Update) == SET)
    {
        // 读取当前按键状态
        uint8_t key1_now = GPIO_ReadInputDataBit(KEY1_PORT, KEY1_PIN);
        uint8_t key2_now = GPIO_ReadInputDataBit(KEY2_PORT, KEY2_PIN);
        uint8_t key3_now = GPIO_ReadInputDataBit(KEY3_PORT, KEY3_PIN);
        
        // KEY1消抖处理
        if(key1_now == KEY_PRESSED)
        {
            if(key1_buf < 3)
            {
                key1_buf++;
            }
            if(key1_buf == 3 && key1_state == KEY_RELEASED)
            {
                key1_state = KEY_PRESSED;
                key_num = 1;       // KEY1按下
                Beep_On();
                beep_count = 10;
            }
        }
        else
        {
            if(key1_buf > 0)
            {
                key1_buf--;
            }
            if(key1_buf == 0)
            {
                key1_state = KEY_RELEASED;
            }
        }
        
        // KEY2消抖处理
        if(key2_now == KEY_PRESSED)
        {
            if(key2_buf < 3)
            {
                key2_buf++;
            }
            if(key2_buf == 3 && key2_state == KEY_RELEASED)
            {
                key2_state = KEY_PRESSED;
                key_num = 2;       // KEY2按下
                Beep_On();
                beep_count = 10;
            }
        }
        else
        {
            if(key2_buf > 0)
            {
                key2_buf--;
            }
            if(key2_buf == 0)
            {
                key2_state = KEY_RELEASED;
            }
        }
        
        // KEY3消抖处理
        if(key3_now == KEY_PRESSED)
        {
            if(key3_buf < 3)
            {
                key3_buf++;
            }
            if(key3_buf == 3 && key3_state == KEY_RELEASED)
            {
                key3_state = KEY_PRESSED;
                key_num = 3;       // KEY3按下
                Beep_On();
                beep_count = 10;
            }
        }
        else
        {
            if(key3_buf > 0)
            {
                key3_buf--;
            }
            if(key3_buf == 0)
            {
                key3_state = KEY_RELEASED;
            }
        }
        
        // 蜂鸣器计时关闭
        if(beep_count > 0)
        {
            beep_count--;
            if(beep_count == 0)
            {
                Beep_Off();
            }
        }
        
        // 清除更新中断标志
        TIM_ClearITPendingBit(TIM2, TIM_IT_Update);
    }
}

/**
  * 函    数：获取按键触发标志
  * 返 回 值：1/2/3=对应按键按下，0=无按键
  * 说    明：调用后自动清除标志
  */
uint8_t Time2_Get_KeyNum(void)
{
    uint8_t tmp = key_num;
    key_num = 0;
    return tmp;
}
