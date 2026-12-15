const { prisma, toId } = require("../db/prisma");

/** Всё, что нужно для показа карточки тренеру и модератору. */
const CARD_INCLUDE = {
  user: { select: { id: true, email: true, first_name: true, last_name: true, is_active: true } },
  moderator: { select: { id: true, first_name: true, last_name: true, email: true } },
  specializations: {
    select: { specialization: { select: { id: true, code: true, name: true, sort_order: true } } },
  },
  certificates: { orderBy: [{ created_at: "asc" }, { id: "asc" }] },
};

async function getCard(coachId) {
  return prisma.coach_profiles.findUnique({
    where: { user_id: toId(coachId) },
    include: CARD_INCLUDE,
  });
}

async function listSpecializations() {
  return prisma.specializations.findMany({ orderBy: [{ sort_order: "asc" }, { id: "asc" }] });
}

async function findSpecializationsByCodes(codes) {
  return prisma.specializations.findMany({ where: { code: { in: codes } }, select: { id: true, code: true } });
}

/**
 * Обновляет поля карточки, только если она в одном из разрешённых статусов.
 * Проверка статуса и запись — одним UPDATE ... WHERE, без гонки «прочитал → изменил».
 * Возвращает false, если статус уже не позволяет правку.
 */
async function updateCardIfStatus(coachId, allowedStatuses, { profile, user }) {
  const id = toId(coachId);
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.coach_profiles.updateMany({
      where: { user_id: id, moderation_status: { in: allowedStatuses } },
      data: { ...profile, updated_at: new Date() },
    });
    if (count === 0) return false;
    if (user && Object.keys(user).length > 0) {
      await tx.users.update({ where: { id }, data: { ...user, updated_at: new Date() } });
    }
    return true;
  });
}

/** Полностью заменяет набор специализаций тренера (если статус позволяет правку). */
async function replaceSpecializationsIfStatus(coachId, allowedStatuses, specializationIds) {
  const id = toId(coachId);
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.coach_profiles.updateMany({
      where: { user_id: id, moderation_status: { in: allowedStatuses } },
      data: { updated_at: new Date() },
    });
    if (count === 0) return false;
    await tx.coach_specializations.deleteMany({ where: { coach_id: id } });
    if (specializationIds.length > 0) {
      await tx.coach_specializations.createMany({
        data: specializationIds.map((specialization_id) => ({ coach_id: id, specialization_id })),
      });
    }
    return true;
  });
}

async function addCertificate(coachId, data) {
  return prisma.coach_certificates.create({
    data: {
      coach_id: toId(coachId),
      title: data.title,
      issuer: data.issuer,
      issued_year: data.issuedYear,
      file_url: data.fileUrl,
    },
  });
}

/** Удаляет сертификат только своего тренера. */
async function deleteCertificate(coachId, certificateId) {
  const { count } = await prisma.coach_certificates.deleteMany({
    where: { id: toId(certificateId), coach_id: toId(coachId) },
  });
  return count > 0;
}

async function countCertificates(coachId) {
  return prisma.coach_certificates.count({ where: { coach_id: toId(coachId) } });
}

/**
 * Смена статуса модерации с проверкой исходного статуса (переход конечного автомата).
 * Возвращает false, если карточка уже не в ожидаемом статусе.
 */
async function transitionStatus(coachId, fromStatuses, data) {
  const { count } = await prisma.coach_profiles.updateMany({
    where: { user_id: toId(coachId), moderation_status: { in: fromStatuses } },
    data: { ...data, updated_at: new Date() },
  });
  return count > 0;
}

async function listForModeration({ status }) {
  return prisma.coach_profiles.findMany({
    where: status ? { moderation_status: status } : {},
    include: {
      user: { select: { id: true, email: true, first_name: true, last_name: true, is_active: true } },
      specializations: { select: { specialization: { select: { code: true, name: true } } } },
      _count: { select: { certificates: true } },
    },
    // сначала самые давние заявки — очередь «первым пришёл — первым проверен»
    orderBy: [{ submitted_at: { sort: "asc", nulls: "last" } }, { user_id: "asc" }],
  });
}

async function countByStatus() {
  const rows = await prisma.coach_profiles.groupBy({
    by: ["moderation_status"],
    _count: { _all: true },
  });
  return Object.fromEntries(rows.map((r) => [r.moderation_status, r._count._all]));
}

async function setCertificateVerified(certificateId, verified) {
  const { count } = await prisma.coach_certificates.updateMany({
    where: { id: toId(certificateId) },
    data: { is_verified: verified, verified_at: verified ? new Date() : null },
  });
  if (count === 0) return null;
  return prisma.coach_certificates.findUnique({ where: { id: toId(certificateId) } });
}

module.exports = {
  getCard,
  listSpecializations,
  findSpecializationsByCodes,
  updateCardIfStatus,
  replaceSpecializationsIfStatus,
  addCertificate,
  deleteCertificate,
  countCertificates,
  transitionStatus,
  listForModeration,
  countByStatus,
  setCertificateVerified,
};
