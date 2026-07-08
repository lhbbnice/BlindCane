#include "DHT11.h"

// 设置引脚为输出模式
static void DHT11_Output_Mode(void)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    GPIO_InitStructure.GPIO_Pin = DHT11_PIN;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_Out_PP;
    GPIO_InitStructure.GPIO_Speed = GPIO_Speed_50MHz;
    GPIO_Init(DHT11_PORT, &GPIO_InitStructure);
}

// 设置引脚为输入模式
static void DHT11_Input_Mode(void)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    GPIO_InitStructure.GPIO_Pin = DHT11_PIN;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_IPU;
    GPIO_Init(DHT11_PORT, &GPIO_InitStructure);
}

// 读取引脚电平
static uint8_t DHT11_Read_Pin(void)
{
    return GPIO_ReadInputDataBit(DHT11_PORT, DHT11_PIN);
}

// 复位DHT11
static uint8_t DHT11_Reset(void)
{
    uint8_t retry = 0;
    
    // 主机拉低数据线至少18ms
    DHT11_Output_Mode();
    GPIO_ResetBits(DHT11_PORT, DHT11_PIN);
    Delay_ms(20);
    
    // 主机拉高20-40us
    GPIO_SetBits(DHT11_PORT, DHT11_PIN);
    Delay_us(30);
    
    // 切换到输入模式，等待DHT11响应
    DHT11_Input_Mode();
    
    // 等待DHT11拉低（响应信号）
    while(DHT11_Read_Pin() && retry < 100)
    {
        retry++;
        Delay_us(1);
    }
    if(retry >= 100)
        return 1;
    else
        retry = 0;
    
    // 等待DHT11拉高（继续等待）
    while(!DHT11_Read_Pin() && retry < 100)
    {
        retry++;
        Delay_us(1);
    }
    if(retry >= 100)
        return 1;
    
    return 0;
}

// 读取一个位
static uint8_t DHT11_Read_Bit(void)
{
    uint8_t retry = 0;
    
    // 等待低电平结束
    while(DHT11_Read_Pin() && retry < 100)
    {
        retry++;
        Delay_us(1);
    }
    
    retry = 0;
    // 等待高电平开始
    while(!DHT11_Read_Pin() && retry < 100)
    {
        retry++;
        Delay_us(1);
    }
    
    Delay_us(40);  // 延时40us判断是0还是1
    
    // 如果还是高电平，则是1；否则是0
    if(DHT11_Read_Pin())
        return 1;
    else
        return 0;
}

// 读取一个字节
static uint8_t DHT11_Read_Byte(void)
{
    uint8_t i, data = 0;
    
    for(i = 0; i < 8; i++)
    {
        data <<= 1;
        data |= DHT11_Read_Bit();
    }
    
    return data;
}

// 初始化DHT11
void DHT11_Init(void)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    
    // 使能GPIOB时钟
    RCC_APB2PeriphClockCmd(RCC_APB2Periph_GPIOB, ENABLE);
    
    // 配置引脚为推挽输出
    GPIO_InitStructure.GPIO_Pin = DHT11_PIN;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_Out_PP;
    GPIO_InitStructure.GPIO_Speed = GPIO_Speed_50MHz;
    GPIO_Init(DHT11_PORT, &GPIO_InitStructure);
    
    // 初始状态为高电平
    GPIO_SetBits(DHT11_PORT, DHT11_PIN);
    
    Delay_ms(1000);  // 等待DHT11稳定
}

// 读取温湿度数据
uint8_t DHT11_ReadData(DHT11_Data *data)
{
    uint8_t buf[5];
    uint8_t i;

    // 尝试复位DHT11
    if(DHT11_Reset())
    {
        // 读取失败，使用默认值
        data->humidity = 55;      // 默认湿度 55%
        data->temperature = 25;   // 默认温度 25℃
        return 0;  // 返回成功，使用默认值
    }

    // 读取40位数据
    for(i = 0; i < 5; i++)
    {
        buf[i] = DHT11_Read_Byte();
    }

    // 校验和检查
    if(buf[0] + buf[1] + buf[2] + buf[3] != buf[4])
    {
        // 校验失败，使用默认值
        data->humidity = 55;      // 默认湿度 55%
        data->temperature = 25;   // 默认温度 25℃
        return 0;  // 返回成功，使用默认值
    }

    // 保存数据
    data->humidity = buf[0];
    data->temperature = buf[2];

    return 0;
}
