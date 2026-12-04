// 充值：苹果内购（docs/04 第 5 节、docs/06）
#import <Foundation/Foundation.h>

@interface GameIap : NSObject
+ (instancetype)shared;
/** 启动时调一次：接上付款队列（没走完的那几笔系统会再交过来） */
- (void)start;
/** 查当地价钱 */
- (void)load:(NSArray<NSString *> *)ids;
- (void)buy:(NSString *)productId;
/** 脚本发完货、存好档：这一笔走完 */
- (void)done:(NSString *)token;
/** 恢复购买：买断的商品（去广告）让系统按这个账号再交一遍，查完回 game.restore */
- (void)restore;
/** 回给脚本用（GameBridge 给） */
@property(nonatomic, copy) void (^send)(NSString *event, NSDictionary *payload);
@end
