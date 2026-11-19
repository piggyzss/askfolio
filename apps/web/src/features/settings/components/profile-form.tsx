"use client";

/**
 * 设置页「个人资料」: 头像 (上传照片 / 移除照片, 回到默认头像) 和昵称.
 *
 * 头像点了就存 (和其他设置一样没有保存按钮); 昵称是打字的, 等用户按「保存」或回车再提交.
 * 上传前先在浏览器里把照片裁成正方形、缩到 256px: 手机拍的照片动辄几 MB, 头像最大只显示 80px,
 * 原图传上去既慢又占库; 后端只收 300KB 以内的图.
 * 每次保存后 Server Action 会把新的名字和头像写回登录会话, 页面顶部的头像跟着换.
 */

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useT } from "@/components/layout/locale-provider";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { ProfileSettings } from "@/lib/api/client";
import { avatarSrc } from "@/lib/auth/avatar";
import {
  type ProfileResult,
  resetAvatarAction,
  saveNicknameAction,
  uploadAvatarAction,
} from "../actions";
import type { SaveStatus } from "../hooks/auto-save";
import { SaveNote, SettingRow } from "./setting-row";

const AVATAR_PX = 256;
const ACCEPT = "image/png,image/jpeg,image/webp";

export function ProfileForm({ initial }: { initial: ProfileSettings }) {
  const t = useT().settings.profile;
  const [profile, setProfile] = useState(initial);
  // 输入框默认填现在显示的名字: 自己设过的昵称, 没设过就是登录方式带来的名字
  const [nickname, setNickname] = useState(shownName(initial));
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [uploading, setUploading] = useState(false);
  const [, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const current = profile.user.avatar;

  function run(action: () => Promise<ProfileResult>, after?: () => void) {
    setStatus("saving");
    startTransition(async () => {
      const result = await action();
      after?.();
      if ("error" in result) {
        setStatus({ error: result.error });
        return;
      }
      setProfile(result.profile);
      setNickname(shownName(result.profile));
      setStatus("saved");
      // Server Action 这次响应里重新渲染页面时, 读到的还是请求带来的旧会话 cookie;
      // 再刷新一次 (带着刚写回的新 cookie), 页面顶部的名字和头像才换过来
      router.refresh();
    });
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!ACCEPT.split(",").includes(file.type)) {
      setStatus({ error: t.unsupported });
      return;
    }
    setUploading(true);
    let blob: Blob;
    try {
      blob = await squareThumbnail(file, AVATAR_PX);
    } catch {
      setUploading(false);
      setStatus({ error: t.unsupported });
      return;
    }
    const form = new FormData();
    form.append("file", blob, "avatar");
    run(
      () => uploadAvatarAction(form),
      () => setUploading(false),
    );
  }

  return (
    <Card className="space-y-6">
      <SettingRow title={t.avatar.title} description={t.avatar.description}>
        <div className="flex items-center gap-4">
          <Avatar src={avatarSrc(current)} size="lg" />
          <div className="flex flex-col items-start gap-2">
            <Button variant="secondary" size="sm" disabled={uploading} onClick={() => fileInput.current?.click()}>
              {uploading ? t.uploading : t.upload}
            </Button>
            {profile.custom_avatar && (
              <Button variant="ghost" size="compact" onClick={() => run(resetAvatarAction)}>
                {t.reset}
              </Button>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT}
            className="hidden"
            data-testid="avatar-file"
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = ""; // 同一张图再选一次也触发 change
            }}
          />
        </div>
      </SettingRow>

      <div className="border-t border-line" />

      <SettingRow title={t.nickname.title} description={t.nickname.description}>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveNicknameAction(nicknameToSave(nickname, profile)));
          }}
        >
          <div className="w-full sm:w-56">
            <Input
              aria-label={t.nickname.title}
              value={nickname}
              maxLength={30}
              placeholder={t.nicknamePlaceholder(profile.provider_name ?? "")}
              onChange={(e) => setNickname(e.target.value)}
            />
          </div>
          <Button type="submit" variant="secondary" disabled={nickname.trim() === shownName(profile)}>
            {t.save}
          </Button>
        </form>
      </SettingRow>

      <SaveNote status={status} saved={t.saved} />
    </Card>
  );
}

/** 现在显示的名字 (输入框的初始值) */
function shownName(profile: ProfileSettings): string {
  return profile.nickname ?? profile.provider_name ?? "";
}

/** 要存的昵称: 和登录方式带来的名字一样 = 不自定义 (存空), 以后那边改名这里跟着变 */
function nicknameToSave(value: string, profile: ProfileSettings): string {
  const v = value.trim();
  return v === profile.provider_name ? "" : v;
}

/** 照片 → 居中裁成正方形, 缩到 size×size. 优先 WebP (小); 浏览器不会编码 WebP 时 (旧 Safari) 退回 JPEG */
async function squareThumbnail(file: File, size: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  const toBlob = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.86));
  const webp = await toBlob("image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await toBlob("image/jpeg");
  if (!jpeg) throw new Error("encode failed");
  return jpeg;
}
