// This same list is used by the provisioning script and the webhook receiver.
export const events = [
  'checkout.session.completed', 'checkout.session.expired',
  'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed',
  'customer.subscription.created', 'customer.subscription.updated',
  'customer.subscription.deleted', 'customer.subscription.paused', 'customer.subscription.resumed',
  'invoice.paid', 'invoice.payment_failed', 'invoice.payment_action_required',
  'invoice.marked_uncollectible', 'invoice.voided',
  'charge.refunded', 'charge.dispute.created', 'radar.early_fraud_warning.created','invoice_payment.paid'
]
