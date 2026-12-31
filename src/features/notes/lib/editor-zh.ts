import { configure } from '@gravity-ui/uikit'
import { addComponentKeysets } from '@gravity-ui/uikit/i18n'

// Chinese keysets for the Gravity markdown editor namespaces (NAMESPACE = 'g-md-').
// The package only ships `en`/`ru`, so we register `zh` keysets and switch the
// global UIKit language to `zh` (falling back to `en` for anything missing).

const bundle = {
  'error-title': 'YFM 编辑器错误',
  'parse-error-hint': '无法解析你的标记，请检查错误。',
  settings_wysiwyg: '可视化编辑器（所见即所得）',
  settings_markup: 'Markdown 源码',
  settings_menubar: '工具栏',
  settings_hint: '你可以关闭顶部菜单，并使用 “/” 或 “+” 按钮调用所有命令。',
  'settings_split-mode': '分屏模式',
  'split-mode-text': '预览',
  'settings_split-mode-hint': '将编辑器拆分为预览和编辑两个窗口',
  'settings_tab-focus': 'Tab 导航',
  'settings_tab-focus-hint':
    '在焦点导航和编辑器命令之间切换 Tab 键。在编辑器中按 {{shortcut}} 切换此设置',
  'tab-focus-mode_hint': '按 {{shortcut}} 切换 Tab 导航。',
  'tab-focus-mode_focus': '已启用 Tab 导航',
  'tab-focus-mode_indent': '已禁用 Tab 导航',
  markup_placeholder: '在此输入标记',
  preview_label: '预览',
  settings_label: '设置',
}

const placeholder = {
  doc_empty: "输入文本，或键入 '/' 打开命令列表",
  doc_empty_mobile: '输入文本',
  checkbox: '添加任务或检查点的描述',
  codeblock: '向代码块添加代码或文本',
  deflist_term: '定义术语',
  deflist_desc: '定义描述',
  heading: '标题',
  cut_title: '折叠标题',
  cut_content: '添加点击时显示的文本',
  note_title: '笔记标题',
  note_content: '添加笔记内容',
  block: '带装饰的块',
  layout_cell: '文本',
  table_cell: '单元格内容',
  select_filter: '搜索',
}

const menubar = {
  bold: '加粗',
  checkbox: '复选框',
  code: '代码',
  code_inline: '行内代码',
  codeblock: '代码块',
  colorify: '文字颜色',
  colorify__color_blue: '蓝色',
  colorify__color_default: '默认',
  colorify__color_gray: '灰色',
  colorify__color_green: '绿色',
  colorify__color_orange: '橙色',
  colorify__color_red: '红色',
  colorify__color_violet: '紫色',
  colorify__color_yellow: '黄色',
  colorify__group_text: '文本',
  cut: '折叠',
  emoji: '表情',
  file: '文件',
  heading: '标题',
  heading1: '一级标题',
  heading2: '二级标题',
  heading3: '三级标题',
  heading4: '四级标题',
  heading5: '五级标题',
  heading6: '六级标题',
  hrule: '分隔线',
  image: '图片',
  italic: '斜体',
  link: '链接',
  list: '列表',
  list__action_lift: '提升层级',
  list__action_sink: '降低层级',
  list_action_disabled: '与列表逻辑冲突',
  mark: '标记',
  mono: '等宽',
  more_action: '更多操作',
  move_list: '移动列表项',
  note: '笔记',
  olist: '有序列表',
  quote: '引用',
  redo: '重做',
  strike: '删除线',
  table: '表格',
  tabs: '分栏',
  text: '文本',
  ulist: '无序列表',
  underline: '下划线',
  undo: '撤销',
}

const common = {
  delete: '删除',
  edit: '编辑',
  toolbar_action_disabled: '不兼容的标记元素',
}

const codeblock = {
  remove: '移除',
  empty_option: '未找到匹配项',
  code_wrapping: '自动换行',
  show_line_numbers: '行号',
}

const search = {
  'label_case-sensitive': '区分大小写',
  'label_whole-word': '全词匹配',
  title: '搜索和替换',
  action_close: '关闭',
  action_replace: '替换',
  action_replace_all: '全部替换',
  action_next: '下一个',
  action_prev: '上一个',
  action_expand: '展开替换表单',
  title_search: '查找',
  title_replace: '替换为',
  search_counter: '{{current}} / {{total}}',
  search_placeholder: '搜索文本',
}

const suggest = {
  'error-title': '错误',
  'error-desc': '加载错误',
  'empty-msg': '未找到',
}

addComponentKeysets({ zh: bundle }, 'g-md-bundle')
addComponentKeysets({ zh: placeholder }, 'g-md-placeholder')
addComponentKeysets({ zh: menubar }, 'g-md-menubar')
addComponentKeysets({ zh: common }, 'g-md-common')
addComponentKeysets({ zh: codeblock }, 'g-md-codeblock')
addComponentKeysets({ zh: search }, 'g-md-search')
addComponentKeysets({ zh: suggest }, 'g-md-suggest')

configure({ lang: 'zh', fallbackLang: 'en' })
