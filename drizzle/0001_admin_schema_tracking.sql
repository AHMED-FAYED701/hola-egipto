ALTER TABLE `cruise_types_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
ALTER TABLE `cruises_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
ALTER TABLE `departures_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
ALTER TABLE `destinations_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
ALTER TABLE `durations_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
ALTER TABLE `excursions_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
ALTER TABLE `guide_topics_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
ALTER TABLE `guides_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
ALTER TABLE `pages_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
ALTER TABLE `regions_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
ALTER TABLE `site_settings` ADD `clarity_id` varchar(32);--> statement-breakpoint
ALTER TABLE `site_settings` ADD `head_meta` longtext;--> statement-breakpoint
ALTER TABLE `site_settings` ADD `schema_global` longtext;--> statement-breakpoint
ALTER TABLE `tours_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
ALTER TABLE `trip_styles_i18n` ADD `seo_schema` longtext;--> statement-breakpoint
UPDATE `site_settings` SET `gtm_id` = 'GTM-5LXZ6F6M' WHERE `gtm_id` IS NULL OR `gtm_id` = '';--> statement-breakpoint
UPDATE `site_settings` SET `clarity_id` = 'zsep5bymux' WHERE `clarity_id` IS NULL OR `clarity_id` = '';--> statement-breakpoint
UPDATE `site_settings` SET `head_meta` = '[{"name":"google-site-verification","content":"32ToSfzTjWTKg1dVJmsbUzdNCysRR7vuaDqPSVk782Q"},{"name":"business-profile-verification","content":"Pg9mBRrl0KZnK6maYmXRszTW_tWbm69t8qVut6fTHrk"}]' WHERE `head_meta` IS NULL OR `head_meta` = '' OR `head_meta` = 'null' OR `head_meta` = '[]';
