package attachment

// MarkDeletedByRef 将指定业务 ID（如任务）关联的附件标记为已删除。
// 供 task 包在删除任务时调用；不存在任何附件时静默返回。
func MarkDeletedByRef(refID uint) error {
	db, err := getDB()
	if err != nil {
		return err
	}
	return db.Model(&Attachment{}).Where("ref_id = ?", refID).Update("deleted", true).Error
}
