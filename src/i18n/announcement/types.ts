/** 公告与更新日志的内容结构（语言包 JSON 的形状） */

export interface AnnouncementBlock {
  type: string;
  className?: string;
  text?: string;
  items?: string[];
  segments?: { text: string; link?: string }[];
}

export interface ChangelogSection {
  version: string;
  title: string;
  defaultOpen?: boolean;
  items: string[];
}

export interface AnnouncementLocaleContent {
  announcement?: { blocks?: AnnouncementBlock[] };
  changelog?: { sections?: ChangelogSection[] };
  [key: string]: unknown;
}
