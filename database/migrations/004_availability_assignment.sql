USE Sql1031595_2;

SET @msr_index_exists = (
  SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema = DATABASE() AND table_name = 'msr_availability_requests'
    AND index_name = 'unique_assignment_request'
);
SET @msr_add_index = IF(@msr_index_exists = 0,
  'ALTER TABLE msr_availability_requests ADD UNIQUE KEY unique_assignment_request (staff_id, project_id, starts_on, ends_on, email_hash)',
  'SELECT 1');
PREPARE msr_add_index FROM @msr_add_index;
EXECUTE msr_add_index;
DEALLOCATE PREPARE msr_add_index;
