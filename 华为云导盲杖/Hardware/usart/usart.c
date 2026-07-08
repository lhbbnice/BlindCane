#include "stm32f10x.h"
#include "usart.h"
#include "Delay.h"
#include <stdio.h>
#include <string.h>

#pragma import(__use_no_semihosting)

struct __FILE
{
	int handle;
};

FILE __stdout;

void _sys_exit(int x)
{
	x = x;
}

u8 USART2_RX_BUF[1024] = {0};  // 接收缓冲区（增大到1024字节）
u8 USART2_RX_STA = 0;          // 接收状态标志位
u8 Flag_usart2_receive_OK = 0;  // 接收到OK标志
u8 Flag_usart2_receive_GT = 0;  // 接收到>标志(透传模式)
u8 Flag_usart2_receive_CONNECT = 0;  // 接收到CONNECT OK标志
u8 Flag_mqtt_msg_received = 0;  // 接收到MQTT消息标志
u8 LED_Status = 0;  // LED状态: 0=off, 1=on
char cmd_dm[64] = {0};  // 存储dm参数的值

// USART1: PA9=TX, PA10=RX
void Usart1_Init(u32 bound)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    USART_InitTypeDef USART_InitStructure;
    
    RCC_APB2PeriphClockCmd(RCC_APB2Periph_USART1 | RCC_APB2Periph_GPIOA, ENABLE);
    
    // PA9 TX
    GPIO_InitStructure.GPIO_Pin = GPIO_Pin_9;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_AF_PP;
    GPIO_InitStructure.GPIO_Speed = GPIO_Speed_50MHz;
    GPIO_Init(GPIOA, &GPIO_InitStructure);
    
    // PA10 RX
    GPIO_InitStructure.GPIO_Pin = GPIO_Pin_10;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_IN_FLOATING;
    GPIO_Init(GPIOA, &GPIO_InitStructure);
    
    USART_InitStructure.USART_BaudRate = bound;
    USART_InitStructure.USART_WordLength = USART_WordLength_8b;
    USART_InitStructure.USART_StopBits = USART_StopBits_1;
    USART_InitStructure.USART_Parity = USART_Parity_No;
    USART_InitStructure.USART_Mode = USART_Mode_Rx | USART_Mode_Tx;
    USART_InitStructure.USART_HardwareFlowControl = USART_HardwareFlowControl_None;
    USART_Init(USART1, &USART_InitStructure);
    
    USART_Cmd(USART1, ENABLE);
}

void Usart1_SendByte(u8 byte)
{
    USART_SendData(USART1, byte);
    while(USART_GetFlagStatus(USART1, USART_FLAG_TC) == RESET);
}

void Usart1_SendString(char *str)
{
    while(*str)
    {
        Usart1_SendByte(*str++);
    }
}

u8 Usart1_Receive(void)
{
    while(USART_GetFlagStatus(USART1, USART_FLAG_RXNE) == RESET);
    return USART_ReceiveData(USART1);
}


void Usart2_Init(u32 bound)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    USART_InitTypeDef USART_InitStructure;
    NVIC_InitTypeDef NVIC_InitStructure;

    RCC_APB2PeriphClockCmd(RCC_APB2Periph_GPIOA | RCC_APB2Periph_AFIO, ENABLE);
    RCC_APB1PeriphClockCmd(RCC_APB1Periph_USART2, ENABLE);

    // PA2 TX
    GPIO_InitStructure.GPIO_Pin = GPIO_Pin_2;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_AF_PP;
    GPIO_InitStructure.GPIO_Speed = GPIO_Speed_50MHz;
    GPIO_Init(GPIOA, &GPIO_InitStructure);

    // PA3 RX
    GPIO_InitStructure.GPIO_Pin = GPIO_Pin_3;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_IN_FLOATING;
    GPIO_Init(GPIOA, &GPIO_InitStructure);

    USART_InitStructure.USART_BaudRate = bound;
    USART_InitStructure.USART_WordLength = USART_WordLength_8b;
    USART_InitStructure.USART_StopBits = USART_StopBits_1;
    USART_InitStructure.USART_Parity = USART_Parity_No;
    USART_InitStructure.USART_Mode = USART_Mode_Rx | USART_Mode_Tx;
    USART_InitStructure.USART_HardwareFlowControl = USART_HardwareFlowControl_None;
    USART_Init(USART2, &USART_InitStructure);

    // USART2中断配置
    NVIC_InitStructure.NVIC_IRQChannel = USART2_IRQn;
    NVIC_InitStructure.NVIC_IRQChannelPreemptionPriority = 3;
    NVIC_InitStructure.NVIC_IRQChannelSubPriority = 3;
    NVIC_InitStructure.NVIC_IRQChannelCmd = ENABLE;
    NVIC_Init(&NVIC_InitStructure);

    // 开启接收中断
    USART_ITConfig(USART2, USART_IT_RXNE, ENABLE);

    USART_Cmd(USART2, ENABLE);
}

void Usart2_SendByte(u8 byte)
{
    USART_SendData(USART2, byte);
    while(USART_GetFlagStatus(USART2, USART_FLAG_TC) == RESET);
}

void Usart2_SendString(char *str)
{
    while(*str)
    {
        Usart2_SendByte(*str++);
    }
}

u8 Usart2_Receive(void)
{
    while(USART_GetFlagStatus(USART2, USART_FLAG_RXNE) == RESET);
    return USART_ReceiveData(USART2);
}

// USART3: PB10=TX, PB11=RX
void Usart3_Init(u32 bound)
{
    GPIO_InitTypeDef GPIO_InitStructure;
    USART_InitTypeDef USART_InitStructure;
    NVIC_InitTypeDef NVIC_InitStructure;

    RCC_APB2PeriphClockCmd(RCC_APB2Periph_GPIOB | RCC_APB2Periph_AFIO, ENABLE);
    RCC_APB1PeriphClockCmd(RCC_APB1Periph_USART3, ENABLE);

    // PB10 TX
    GPIO_InitStructure.GPIO_Pin = GPIO_Pin_10;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_AF_PP;
    GPIO_InitStructure.GPIO_Speed = GPIO_Speed_50MHz;
    GPIO_Init(GPIOB, &GPIO_InitStructure);

    // PB11 RX
    GPIO_InitStructure.GPIO_Pin = GPIO_Pin_11;
    GPIO_InitStructure.GPIO_Mode = GPIO_Mode_IN_FLOATING;
    GPIO_Init(GPIOB, &GPIO_InitStructure);

    USART_InitStructure.USART_BaudRate = bound;
    USART_InitStructure.USART_WordLength = USART_WordLength_8b;
    USART_InitStructure.USART_StopBits = USART_StopBits_1;
    USART_InitStructure.USART_Parity = USART_Parity_No;
    USART_InitStructure.USART_Mode = USART_Mode_Rx | USART_Mode_Tx;
    USART_InitStructure.USART_HardwareFlowControl = USART_HardwareFlowControl_None;
    USART_Init(USART3, &USART_InitStructure);

    // USART3中断配置
    NVIC_InitStructure.NVIC_IRQChannel = USART3_IRQn;
    NVIC_InitStructure.NVIC_IRQChannelPreemptionPriority = 2;
    NVIC_InitStructure.NVIC_IRQChannelSubPriority = 2;
    NVIC_InitStructure.NVIC_IRQChannelCmd = ENABLE;
    NVIC_Init(&NVIC_InitStructure);

    // 开启接收中断
    USART_ITConfig(USART3, USART_IT_RXNE, ENABLE);

    USART_Cmd(USART3, ENABLE);
}

void Usart3_SendByte(u8 byte)
{
    USART_SendData(USART3, byte);
    while(USART_GetFlagStatus(USART3, USART_FLAG_TC) == RESET);
}

void Usart3_SendString(char *str)
{
    while(*str)
    {
        Usart3_SendByte(*str++);
    }
}

u8 Usart3_Receive(void)
{
    while(USART_GetFlagStatus(USART3, USART_FLAG_RXNE) == RESET);
    return USART_ReceiveData(USART3);
}

// printf重定向到USART1
int fputc(int ch, FILE *f)
{
    USART_SendData(USART1, (u8)ch);
    while(USART_GetFlagStatus(USART1, USART_FLAG_TC) == RESET);
    return ch;
}

// 等待USART2接收到OK
void AIR780E_WaitForOK(u32 timeout_ms)
{
    u32 timeout = 0;
    u32 max_count = timeout_ms / 10;
    
    Flag_usart2_receive_OK = 0;
    
    while((Flag_usart2_receive_OK == 0) && (timeout < max_count))
    {
        Delay_ms(10);
        timeout++;
    }
}

// 发送AT指令并等待OK返回
// 返回值: 1=收到OK, 0=超时
u8 AIR780E_SendATCommand(char *cmd, u32 timeout_ms)
{
    u8 result = 0;

    // 清空接收缓冲区
    USART2_RX_STA = 0;
    memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));

    // 发送AT指令
    Usart2_SendString(cmd);
    Usart2_SendString("\r\n");

    // 等待OK响应
    AIR780E_WaitForOK(timeout_ms);

    // 打印接收到的数据用于调试
    if(USART2_RX_STA > 0)
    {
//        printf("RX[%d]: %s\r\n", USART2_RX_STA, USART2_RX_BUF);
    }
    else
    {
//        printf("RX: No data received\r\n");
    }

    if(Flag_usart2_receive_OK == 1)
    {
        result = 1;
        Flag_usart2_receive_OK = 0;
    }

    // 清空接收缓冲区
    USART2_RX_STA = 0;
    memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));

    return result;
}

// 测试USART2轮询接收
void AIR780E_TestReceive(void)
{
    u32 count = 0;
    u32 timeout = 100;  // 1秒超时

//    printf("Testing USART2 polling receive...\r\n");

    // 发送测试指令
    Usart2_SendString("AT\r\n");

    // 轮询接收
    while(count < timeout)
    {
        if(USART_GetFlagStatus(USART2, USART_FLAG_RXNE) != RESET)
        {
            u8 data = USART_ReceiveData(USART2);
//            printf("Received: 0x%02X (%c)\r\n", data, data);

            if(USART2_RX_STA < 63)
            {
                USART2_RX_BUF[USART2_RX_STA++] = data;
                USART2_RX_BUF[USART2_RX_STA] = '\0';
            }
        }
        Delay_ms(10);
        count++;
    }

    if(USART2_RX_STA > 0)
    {
//        printf("Total received %d bytes: %s\r\n", USART2_RX_STA, USART2_RX_BUF);
    }
    else
    {
//        printf("No data received via polling!\r\n");
    }
}

// 测试不同波特率
void AIR780E_TestBaudRates(void)
{
    u32 baudrates[] = {115200, 9600, 57600, 38400, 19200};
    u8 i;

//    printf("\r\n=== Testing Different Baud Rates ===\r\n");

    for(i = 0; i < 5; i++)
    {
//        printf("\r\nTrying %d baud...\r\n", baudrates[i]);

        // 关闭USART2
        USART_Cmd(USART2, DISABLE);

        // 重新初始化USART2为新波特率
        Usart2_Init(baudrates[i]);

        // 清空缓冲区
        USART2_RX_STA = 0;
        memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));

        // 发送AT
        Usart2_SendString("AT\r\n");
        Delay_ms(500);

        // 检查是否收到数据
        if(USART2_RX_STA > 0)
        {
//            printf("Success! Received %d bytes at %d baud\r\n", USART2_RX_STA, baudrates[i]);
//            printf("Data: %s\r\n", USART2_RX_BUF);
            return;
        }
    }

//    printf("\r\nFailed to connect at any baud rate!\r\n");
//    printf("Please check:\r\n");
//    printf("1. AIR780E power supply (3.3V or 5V)\r\n");
//    printf("2. TX/RX connection: STM32 PA2(TX) -> AIR780E RX\r\n");
//    printf("                 STM32 PA3(RX) <- AIR780E TX\r\n");
//    printf("3. Common ground (GND)\r\n");
//    printf("4. AIR780E module is working (test with USB-TTL separately)\r\n");
}

// 诊断AIR780E模块状态
void AIR780E_Diagnose(void)
{
//    printf("\r\n=== AIR780E Module Diagnosis ===\r\n");

    char *test_commands[] = {"AT", "ATI", "AT+CPIN?", "AT+CSQ", "AT+CREG?"};
    u8 num_tests = 5;

    for(u8 i = 0; i < num_tests; i++)
    {
//        printf("\r\nTest %d: Sending %s\r\n", i+1, test_commands[i]);

        // 清空缓冲区
        USART2_RX_STA = 0;
        memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));
        Flag_usart2_receive_OK = 0;

        // 发送指令
        Usart2_SendString(test_commands[i]);
        Usart2_SendString("\r\n");

        // 等待响应
        AIR780E_WaitForOK(2000);

        // 打印所有接收到的数据
//        printf("Received %d bytes: ", USART2_RX_STA);
        for(u16 j = 0; j < USART2_RX_STA; j++)
        {
            if(USART2_RX_BUF[j] >= 32 && USART2_RX_BUF[j] <= 126)
                printf("%c", USART2_RX_BUF[j]);
            else
                printf("[0x%02X]", USART2_RX_BUF[j]);
        }
        printf("\r\n");

        // 检查是否包含ERROR
        if(strstr((char*)USART2_RX_BUF, "ERROR") != NULL)
        {
//            printf("Result: ERROR\r\n");
        }
        else if(Flag_usart2_receive_OK)
        {
//            printf("Result: OK\r\n");
        }
        else
        {
//            printf("Result: No clear response\r\n");
        }

        Delay_ms(500);
    }

//    printf("\r\n=== Diagnosis Complete ===\r\n");
//    printf("\r\nPlease check:\r\n");
//    printf("1. Power supply voltage (should be 3.8V-4.2V)\r\n");
//    printf("2. VBAT and VIO pins are properly connected\r\n");
//    printf("3. PWRKEY pin needs to be toggled to power on/off\r\n");
//    printf("4. Try hardware reset: disconnect power, wait 5s, reconnect\r\n");
}

// AIR780E模块初始化
void AIR780E_Init(void)
{
//    printf("\r\n=== AIR780E Module Init ===\r\n");

    // 先诊断模块状态
    AIR780E_Diagnose();

    // 先测试模块是否响应
//    printf("\r\nTesting module with AT...\r\n");
    if(AIR780E_SendATCommand("AT", 1000) == 0)
    {
//        printf("AIR780E: Module not responding! Check power and connection.\r\n");
//        printf("Please:\r\n");
//        printf("1. Disconnect and reconnect power to the AIR780E module\r\n");
//        printf("2. Wait at least 5 seconds for module to power up\r\n");
//        printf("3. Then reset the STM32 and try again\r\n");
        return;
    }
//    printf("AIR780E: Module responding OK\r\n");

    // 先复位模块，清除之前的状态
//    printf("Resetting module...\r\n");
    if(AIR780E_SendATCommand("ATZ", 5000) == 0)
    {
//        printf("AIR780E: Reset failed, trying AT+CFUN=1,1...\r\n");
        // 如果ATZ不支持，尝试用CFUN复位
        AIR780E_SendATCommand("AT+CFUN=1,1", 5000);
    }
    Delay_ms(2000);  // 等待复位完成

    // 再次测试模块响应
    if(AIR780E_SendATCommand("AT", 1000) == 0)
    {
//        printf("AIR780E: Module not responding after reset!\r\n");
        return;
    }

    // 发送AT指令序列初始化AIR780E模块
    // 1. 开启回显（可选）
    if(AIR780E_SendATCommand("ATE1", 2000) == 0)
    {
//        printf("AIR780E: ATE1 failed (echo may not be supported), continuing...\r\n");
        // 继续执行，不返回
    }
    else
    {
//        printf("AIR780E: ATE1 OK\r\n");
    }
    Delay_ms(500);

    // 2. 设置全功能模式
    if(AIR780E_SendATCommand("AT+CFUN=1", 5000) == 0)
    {
//        printf("AIR780E: AT+CFUN=1 failed!\r\n");
        return;
    }
//    printf("AIR780E: AT+CFUN=1 OK\r\n");
    Delay_ms(1000);

    // 3. 开启网络注册URC
    if(AIR780E_SendATCommand("AT+CEREG=1", 2000) == 0)
    {
//        printf("AIR780E: AT+CEREG=1 failed!\r\n");
        return;
    }
//    printf("AIR780E: AT+CEREG=1 OK\r\n");
    Delay_ms(500);

    // 4. 附加到GPRS网络
    if(AIR780E_SendATCommand("AT+CGATT=1", 5000) == 0)
    {
//        printf("AIR780E: AT+CGATT=1 failed!\r\n");
        return;
    }
//    printf("AIR780E: AT+CGATT=1 OK\r\n");
    Delay_ms(1000);

    // 5. 设置PDP上下文
    if(AIR780E_SendATCommand("AT+CGDCONT=1,\"IP\",\"cmiot\"", 2000) == 0)
    {
//        printf("AIR780E: AT+CGDCONT=1 failed!\r\n");
        return;
    }
//    printf("AIR780E: AT+CGDCONT=1 OK\r\n");
    Delay_ms(500);

    // 6. 激活PDP上下文
    if(AIR780E_SendATCommand("AT+CGACT=1,1", 10000) == 0)
    {
//        printf("AIR780E: AT+CGACT=1,1 failed!\r\n");
        return;
    }
//    printf("AIR780E: AT+CGACT=1,1 OK\r\n");

//    printf("AIR780E: Init complete!\r\n");
}

// 等待USART2接收到CONNECT OK
void AIR780E_WaitForConnectOK(u32 timeout_ms)
{
    u32 timeout = 0;
    u32 max_count = timeout_ms / 10;

    Flag_usart2_receive_CONNECT = 0;

    while((Flag_usart2_receive_CONNECT == 0) && (timeout < max_count))
    {
        Delay_ms(10);
        timeout++;
    }
}

// 连接华为云MQTT服务器
void AIR780E_ConnectHuaweiCloud(void)
{
    char cmd[256];

//    printf("\r\n=== Connecting to Huawei Cloud MQTT ===\r\n");

    // 先关闭回显，避免接收缓冲区被发送指令填满
    if(AIR780E_SendATCommand("ATE0", 2000) == 0)
    {
//        printf("AIR780E: Disable echo failed!\r\n");
    }
    else
    {
//        printf("AIR780E: Echo disabled\r\n");
    }

    Delay_ms(500);

    // 1. 配置MQTT客户端参数
//    printf("Sending AT+MCONFIG...\r\n");

    // 清空接收缓冲区
    USART2_RX_STA = 0;
    memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));
    Flag_usart2_receive_OK = 0;

    // 使用sprintf构造完整指令
    sprintf(cmd, "AT+MCONFIG=\"YOUR_IOTDA_DEVICE_ID_0_0_TIMESTAMP\",\"YOUR_IOTDA_DEVICE_ID\",\"YOUR_IOTDA_DEVICE_SECRET\"");

//    printf("CMD: %s\r\n", cmd);

    // 发送指令
    Usart2_SendString(cmd);
    Usart2_SendString("\r\n");

    // 等待OK或ERROR
    AIR780E_WaitForOK(5000);

    // 打印接收到的数据
    if(USART2_RX_STA > 0)
    {
//        printf("RX[%d]: ", USART2_RX_STA);
        for(u16 i = 0; i < USART2_RX_STA; i++)
        {
            if(USART2_RX_BUF[i] >= 32 && USART2_RX_BUF[i] <= 126)
                printf("%c", USART2_RX_BUF[i]);
            else
                printf("[0x%02X]", USART2_RX_BUF[i]);
        }
        printf("\r\n");
    }
    else
    {
//        printf("RX: No data received\r\n");
    }

    // 检查是否收到OK
    if(Flag_usart2_receive_OK == 0)
    {
//        printf("AIR780E: AT+MCONFIG failed!\r\n");

        // 检查是否收到ERROR
        if(strstr((char*)USART2_RX_BUF, "ERROR") != NULL)
        {
//            printf("Error: Module returned ERROR\r\n");
//            printf("This module may not support AT+MCONFIG command\r\n");
        }

        return;
    }
//    printf("AIR780E: AT+MCONFIG OK\r\n");
    Delay_ms(1000);

    // 2. 建立TCP连接到MQTT服务器
    // AT+MIPSTART="server",port
    sprintf(cmd, "AT+MIPSTART=\"YOUR_IOTDA_MQTT_ENDPOINT\",1883");

    USART2_RX_STA = 0;
    memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));
    Flag_usart2_receive_CONNECT = 0;

    Usart2_SendString(cmd);
    Usart2_SendString("\r\n");

    // 等待CONNECT OK
    AIR780E_WaitForConnectOK(30000);

    if(USART2_RX_STA > 0)
    {
//        printf("RX[%d]: ", USART2_RX_STA);
        for(u16 i = 0; i < USART2_RX_STA; i++)
        {
            if(USART2_RX_BUF[i] >= 32 && USART2_RX_BUF[i] <= 126)
                printf("%c", USART2_RX_BUF[i]);
            else
                printf("[0x%02X]", USART2_RX_BUF[i]);
        }
        printf("\r\n");
    }

    if(Flag_usart2_receive_CONNECT == 0)
    {
//        printf("AIR780E: AT+MIPSTART failed!\r\n");
        return;
    }
//    printf("AIR780E: AT+MIPSTART CONNECT OK\r\n");
    Delay_ms(1000);

    // 3. 连接MQTT服务器
    // AT+MCONNECT=client,keepalive
    sprintf(cmd, "AT+MCONNECT=1,60");

    USART2_RX_STA = 0;
    memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));
    Flag_usart2_receive_CONNECT = 0;

    Usart2_SendString(cmd);
    Usart2_SendString("\r\n");

    // 等待CONNECT OK
    AIR780E_WaitForConnectOK(30000);

    if(USART2_RX_STA > 0)
    {
//        printf("RX[%d]: ", USART2_RX_STA);
        for(u16 i = 0; i < USART2_RX_STA; i++)
        {
            if(USART2_RX_BUF[i] >= 32 && USART2_RX_BUF[i] <= 126)
                printf("%c", USART2_RX_BUF[i]);
            else
                printf("[0x%02X]", USART2_RX_BUF[i]);
        }
        printf("\r\n");
    }

    if(Flag_usart2_receive_CONNECT == 0)
    {
//        printf("AIR780E: AT+MCONNECT failed!\r\n");
        return;
    }
//    printf("AIR780E: AT+MCONNECT CONNACK OK\r\n");

//    printf("\r\n");
//    printf("*********************************************\r\n");
//    printf("*   AIR780E Connected to Huawei Cloud OK!   *\r\n");
//    printf("*********************************************\r\n");
//    printf("\r\n");
}

// 订阅华为云命令主题
void AIR780E_MQTT_Subscribe(void)
{
    char cmd[128];

//    printf("\r\n=== Subscribing to Huawei Cloud Commands ===\r\n");

    // 清空接收缓冲区
    USART2_RX_STA = 0;
    memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));
    Flag_usart2_receive_OK = 0;


    // 构造AT+MSUB指令
    // AT+MSUB=msgid,topic,qos
    sprintf(cmd, "AT+MSUB=\"$oc/devices/YOUR_IOTDA_DEVICE_ID/sys/messages/down\",0");
    Usart2_SendString(cmd);
    Usart2_SendString("\r\n");

    // 等待OK响应
    AIR780E_WaitForOK(5000);

    if(USART2_RX_STA > 0)
    {
//        printf("RX: ");
        for(u16 i = 0; i < USART2_RX_STA; i++)
        {
            if(USART2_RX_BUF[i] >= 32 && USART2_RX_BUF[i] <= 126)
                printf("%c", USART2_RX_BUF[i]);
            else
                printf("[0x%02X]", USART2_RX_BUF[i]);
        }
        printf("\r\n");
    }

    if(Flag_usart2_receive_OK)
    {
//        printf("AIR780E: Subscribe successful!\r\n");
    }
    else
    {
//        printf("AIR780E: Subscribe failed!\r\n");
    }
}

// 发送命令响应到华为云
// 华为云命令下发后需要设备响应，否则会导致命令通道阻塞
void AIR780E_MQTT_CommandResponse(void)
{
    char cmd[512];
    char response_payload[256];

//    printf("\r\n=== Sending Command Response ===\r\n");

    // 华为云命令响应格式 - 简单响应
    sprintf(response_payload, "{\"response\":{\"result\":0}}");
    
    // 重置OK标志
    Flag_usart2_receive_OK = 0;

    // 构造AT+MPUB指令
    sprintf(cmd, "AT+MPUB=\"$oc/devices/YOUR_IOTDA_DEVICE_ID/sys/commands/response\",0,0,\"%s\"",
            response_payload);

//    printf("CMD: %s\r\n", cmd);

    // 发送指令
    Usart2_SendString(cmd);
    Usart2_SendString("\r\n");

    // 等待OK响应,增加超时时间
    u32 timeout = 0;
    while(Flag_usart2_receive_OK == 0 && timeout < 1000)  // 增加到1000次(约100ms)
    {
        Delay_us(100);
        timeout++;
    }

    if(Flag_usart2_receive_OK)
    {
//        printf("AIR780E: Command response OK!\r\n");
    }
    else
    {
//        printf("AIR780E: Command response timeout\r\n");
        // 打印接收到的数据用于调试
        if(USART2_RX_STA > 0)
        {
//            printf("RX[%d]: ", USART2_RX_STA);
            for(u16 i = 0; i < USART2_RX_STA; i++)
            {
                if(USART2_RX_BUF[i] >= 32 && USART2_RX_BUF[i] <= 126)
                    printf("%c", USART2_RX_BUF[i]);
                else
                    printf("[0x%02X]", USART2_RX_BUF[i]);
            }
            printf("\r\n");
        }
    }
}

// 检查是否有MQTT命令消息
// 在主循环中调用，不在中断中调用
u8 AIR780E_CheckForMQTTCommand(void)
{
    // 检查缓冲区中是否有+MSUB消息
    if(strstr((char*)USART2_RX_BUF, "+MSUB") != NULL)
    {
        return 1;
    }
    return 0;
}




// 解析MQTT消息 - 键值对格式
void AIR780E_MQTT_ParseMessage(void)
{
    char *msub_pos;
    char payload[256];
    char *payload_start;
    u16 i;
    char *p;
    char *equal_pos;

    // 找到+MSUB（使用最后一个，避免处理旧数据）
    msub_pos = strstr((char*)USART2_RX_BUF, "+MSUB");
    if(msub_pos == NULL)
    {
        return;
    }

    // 提取payload - 格式: +MSUB: "topic",xx byte,content\r\n
    // 或者: +MSUB:"topic",xx byte,content\r\n
    // 找到第2个逗号后的位置，那就是payload开始
    
    u8 comma_count = 0;
    for(p = msub_pos; *p != '\0'; p++)
    {
        if(*p == ',')
        {
            comma_count++;
            if(comma_count == 2)
            {
                // 跳过逗号后的内容（如 "6 byte" 或 "byte"）
                // 找到下一个逗号或直接跳过
                payload_start = p + 1;
                break;
            }
        }
    }
    
    // 如果没找到两个逗号，尝试其他方法
    if(comma_count < 2)
    {
        // 找到 " byte," 或 " byte" 后的位置
        char *byte_pos = strstr(msub_pos, " byte");
        if(byte_pos != NULL)
        {
            payload_start = byte_pos + 5;
            // 跳过可能的逗号
            while(*payload_start == ',' || *payload_start == ' ')
                payload_start++;
        }
        else
        {
            return;
        }
    }
    else
    {
        // 跳过逗号后的内容到下一个逗号
        for(p = payload_start; *p != '\0'; p++)
        {
            if(*p == ',')
            {
                payload_start = p + 1;
                break;
            }
        }
    }

    // 提取payload内容
    i = 0;
    for(p = payload_start; *p != '"' && *p != '\0' && *p != '\r' && *p != '\n' && i < 255; p++)
    {
        payload[i++] = *p;
    }
    payload[i] = '\0';

//    printf("Message: %s\r\n", payload);

    // 根据payload内容执行不同操作
    if(strcmp(payload, "dmz123") == 0)
    {
        printf("a");
    }
    else if(strcmp(payload, "dmz456") == 0)
    {
        printf("b");
    }

    // 解析dm的值
    equal_pos = strchr(payload, '=');
    if(equal_pos != NULL)
    {
        // 跳过等号
        equal_pos++;
        // 提取值
        i = 0;
        while(*equal_pos != '\0' && *equal_pos != '\r' && *equal_pos != '\n' && i < 63)
        {
            cmd_dm[i++] = *equal_pos++;
        }
        cmd_dm[i] = '\0';
//        printf("dm = %s\r\n", cmd_dm);
    }
}

// 发送MQTT测试消息到华为云
void AIR780E_MQTT_Publish_Test(void)
{
    char cmd[512];

    printf("\r\n=== Publishing to Huawei Cloud ===\r\n");

    // 根据文档要求，MCU发消息时：
    // " 需要转义为 \22  (在C字符串中用 \\22 表示)
    // 原JSON:
    // {
    //     "services": [
    //         {
    //             "service_id": "fan_server",
    //             "properties": {
    //                 "temp": "33.1",
    //                 "hump": "55.2",
    //                 "Longi": "22.681103",
    //                 "Lati": "110.1931834",
    //                 "oxyg": "99",
    //                 "Heart": "88"
    //             }
    //         }
    //     ]
    // }

    // 清空接收缓冲区
    USART2_RX_STA = 0;
    memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));
    Flag_usart2_receive_OK = 0;

    // 构造AT+MPUB指令
    // 注意：\\22在C字符串中编译后是\22
    // AT+MPUB="topic",qos,retain,"payload"
    sprintf(cmd, "AT+MPUB=\"$oc/devices/YOUR_IOTDA_DEVICE_ID/sys/properties/report\",0,0,\"{\\22services\\22:[{\\22service_id\\22:\\22fan_server\\22,\\22properties\\22:{\\22temp\\22:\\2233.1\\22,\\22hump\\22:\\2255.2\\22,\\22Longi\\22:\\2222.681103\\22,\\22Lati\\22:\\22110.1931834\\22,\\22oxyg\\22:\\2299\\22,\\22Heart\\22:\\2288\\22}}]}\"");

//    printf("Sending MQTT publish command...\r\n");
//    printf("Topic: $oc/devices/YOUR_IOTDA_DEVICE_ID/sys/properties/report\r\n");
//    printf("Payload: {\"services\":[{\"service_id\":\"fan_server\",\"properties\":{\"temp\":\"33.1\",\"hump\":\"55.2\",\"Longi\":\"22.681103\",\"Lati\":\"110.1931834\",\"oxyg\":\"99\",\"Heart\":\"88\"}}]}\r\n");
//    printf("Command length: %d bytes\r\n", strlen(cmd));
//    printf("CMD: %s\r\n", cmd);

    // 发送指令
    Usart2_SendString(cmd);
    Usart2_SendString("\r\n");

    // 等待OK响应
    AIR780E_WaitForOK(5000);

    // 打印接收到的数据
    if(USART2_RX_STA > 0)
    {
//        printf("RX[%d]: ", USART2_RX_STA);
        for(u16 i = 0; i < USART2_RX_STA; i++)
        {
            if(USART2_RX_BUF[i] >= 32 && USART2_RX_BUF[i] <= 126)
                printf("%c", USART2_RX_BUF[i]);
            else
                printf("[0x%02X]", USART2_RX_BUF[i]);
        }
        printf("\r\n");
    }

    if(Flag_usart2_receive_OK)
    {
//        printf("AIR780E: MQTT publish successful!\r\n");
    }
    else
    {
//        printf("AIR780E: MQTT publish failed!\r\n");
    }
}

// 发送MQTT消息到华为云（自定义topic和payload）
void AIR780E_MQTT_Publish(char *topic, char *payload_json)
{
    char cmd[512];

    // 清空接收缓冲区
    USART2_RX_STA = 0;
    memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));
    Flag_usart2_receive_OK = 0;

    // 构造AT+MPUB指令
    // AT+MPUB="topic",qos,retain,"payload"
    sprintf(cmd, "AT+MPUB=\"%s\",0,0,\"%s\"", topic, payload_json);

//    printf("\r\n=== Publishing to Huawei Cloud ===\r\n");
//    printf("Topic: %s\r\n", topic);
//    printf("Payload: %s\r\n", payload_json);
//		printf("AT+MPUB Sent OK\r\n");
    // 发送指令
    Usart2_SendString(cmd);
    Usart2_SendString("\r\n");

    // 等待OK响应
    AIR780E_WaitForOK(5000);

    if(Flag_usart2_receive_OK)
    {
//        printf("AIR780E: MQTT publish successful!\r\n");
    }
    else
    {
//        printf("AIR780E: MQTT publish failed!\r\n");
    }
}

// 发送简单的测试消息（不带转义，用于测试格式）
void AIR780E_MQTT_Publish_Simple(void)
{
    char cmd[512];

//    printf("\r\n=== Simple Publish Test ===\r\n");

    USART2_RX_STA = 0;
    memset(USART2_RX_BUF, 0, sizeof(USART2_RX_BUF));
    Flag_usart2_receive_OK = 0;

    // 尝试格式1：直接使用JSON
    sprintf(cmd, "AT+MPUB=\"$oc/devices/YOUR_IOTDA_DEVICE_ID/sys/properties/report\",0,0,\"{\\\"services\\\":[{\\\"service_id\\\":\\\"fan_server\\\",\\\"properties\\\":{\\\"temp\\\":57.1,\\\"hump\\\":60.2,\\\"led\\\":false,\\\"buzzer\\\":true}}]\"");

//    printf("CMD: %s\r\n", cmd);
    Usart2_SendString(cmd);
    Usart2_SendString("\r\n");

    AIR780E_WaitForOK(5000);

    if(USART2_RX_STA > 0)
    {
//        printf("RX: ");
        for(u16 i = 0; i < USART2_RX_STA; i++)
        {
            if(USART2_RX_BUF[i] >= 32 && USART2_RX_BUF[i] <= 126)
                printf("%c", USART2_RX_BUF[i]);
            else
                printf("[0x%02X]", USART2_RX_BUF[i]);
        }
        printf("\r\n");
    }
}

// USART2接收处理函数 - 用于AIR780E模块AT指令接收
void USART2_ReceiveHandler(void)
{
    if(USART_GetITStatus(USART2, USART_IT_RXNE) != RESET)
    {
        // 先读取数据清除中断标志
        u8 data = USART_ReceiveData(USART2);

        if(USART2_RX_STA < sizeof(USART2_RX_BUF) - 1)
        {
            USART2_RX_BUF[USART2_RX_STA++] = data;
            USART2_RX_BUF[USART2_RX_STA] = '\0';
        }

        // 检测接收到"OK"或">"
        if(USART2_RX_STA >= 2)
        {
            if(USART2_RX_BUF[USART2_RX_STA-2] == 'O' && USART2_RX_BUF[USART2_RX_STA-1] == 'K')
            {
                Flag_usart2_receive_OK = 1;
            }
        }

        // 检测接收到"CONNECT OK"或"CONNACK OK"
        if(USART2_RX_STA >= 11)
        {
            if(strstr((char*)USART2_RX_BUF, "CONNECT OK") != NULL ||
               strstr((char*)USART2_RX_BUF, "CONNACK OK") != NULL)
            {
                Flag_usart2_receive_CONNECT = 1;
            }
        }

        // 检测接收到">" (透传模式提示符)
        if(data == '>')
        {
            Flag_usart2_receive_GT = 1;
        }
        
        // 检测接收到"+MSUB" (MQTT订阅消息)
        if(USART2_RX_STA >= 5)
        {
            char *msub_pos = strstr((char*)USART2_RX_BUF, "+MSUB");
            if(msub_pos != NULL)
            {
                // 检查是否收到完整的消息（以\r\n结尾）
                char *rn = strstr(msub_pos, "\r\n");
                if(rn != NULL)
                {
                    Flag_mqtt_msg_received = 1;
                }
            }
        }
    }
}

// USART3接收处理函数 - 用于GPS模块数据接收
void USART3_ReceiveHandler(void)
{
    if(USART_GetITStatus(USART3, USART_IT_RXNE) != RESET)
    {
        // 读取数据并传递给GPS解析函数
        u8 data = USART_ReceiveData(USART3);
        GPS_ParseData(data);
    }
}

