/**
 * 「关于你」: 注册后第一次进来的一页 (手机) / 对话框 (网页), 偏好里的「关于你」, 新建知识库的「用来做什么」.
 * 选项的键和顺序在 @askfolio/core/learner-profile.
 */

export const learnerProfile = {
  title: "A bit about you",
  intro: "Pick a few and questions and explanations will fit you better.",
  /** 网页对话框里多一句: 去哪里改 */
  changeLater: "You can change this anytime in Preferences.",
  roleLabel: "You are",
  roles: { student: "Student", worker: "Working", explorer: "Self-learner" },
  /** 选了身份以后展开的那一组的小标题 */
  detailLabel: { student: "Which stage?", worker: "What do you do?", explorer: "Into what?" },
  details: {
    middle_school: "Middle school",
    high_school: "High school",
    university: "University",
    graduate: "Grad school",
    developer: "Developer",
    designer: "Designer",
    product: "Product",
    finance: "Finance",
    teacher: "Teacher",
    healthcare: "Healthcare",
    programming: "Programming",
    languages: "Languages",
    design: "Design",
    business: "Business",
    humanities: "History & humanities",
    other: "Other",
  },
  usesLabel: "Mainly for",
  usesHint: "pick any",
  purposes: { exam: "Exams", interview: "Interviews", learn: "Learning new things", work: "Work lookups" },
  done: "Done, let's go",
  skip: "Skip for now",
  /** 偏好页 / 设置页 */
  section: "About you",
  sectionHint: "Folio uses this to pick examples, questions and report tips. Change it whenever things change.",
  notSet: "Not set yet",
  notSetHint: "Tell Folio who you are and what you're studying for.",
  usesSummary: (list: string) => `Mainly for: ${list}`,
  edit: "Edit",
  save: "Save",
  /** 列表的分隔 (英文逗号, 中文顿号) */
  listSeparator: ", ",
  /** 新建 / 编辑知识库 */
  purposeLabel: "What's it for?",
  purposeHint: "Starts with what you picked about yourself. Change it if this one is different.",
};
