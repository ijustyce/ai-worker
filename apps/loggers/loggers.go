package loggers

import (
	"sync"

	"github.com/ijustyce/baize/zlog"
)

var config zlog.Config

var initOnce sync.Once

func init() {
	initOnce.Do(func() {
		config = zlog.NewConfig("logs")
	})
}

func GetLogger(name string) (*zlog.Logger, error) {
	return zlog.NewLogger(name, config)
}

func OnStop() {
	zlog.Flush()
}