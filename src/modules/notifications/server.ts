export { NotificationModel, PushSubscriptionModel, type NotificationDocument } from './model';
export { notificationRepository, NotificationRepository } from './repository';
export { notificationService, NotificationService } from './service';
export { publishNotificationEvent, subscribeNotificationEvents } from './events';
export {
  buildDailyNotificationDigestTemplate,
  buildNotificationEmailTemplate,
  buildWeeklyNotificationSummaryTemplate,
} from './emails';
