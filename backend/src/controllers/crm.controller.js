const { query, getClient } = require('../config/database');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// ═══════════════════════════════════════════════════════════════
// ── Contacts ──
// ═══════════════════════════════════════════════════════════════

const listContacts = asyncHandler(async (req, res) => {
  const { search, lifecycle_stage, lead_status, owner, company_id } = req.query;
  const conditions = [];
  const params = [];
  let p = 0;

  if (search) {
    conditions.push(`(c.first_name ILIKE $${++p} OR c.last_name ILIKE $${p} OR c.email ILIKE $${p})`);
    params.push(`%${search}%`);
  }
  if (lifecycle_stage) {
    conditions.push(`c.lifecycle_stage = $${++p}`);
    params.push(lifecycle_stage);
  }
  if (lead_status) {
    conditions.push(`c.lead_status = $${++p}`);
    params.push(lead_status);
  }
  if (owner) {
    conditions.push(`c.owner_agent_id = $${++p}`);
    params.push(owner);
  }
  if (company_id) {
    conditions.push(`c.company_id = $${++p}`);
    params.push(company_id);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT c.*,
            co.name AS company_name,
            o.display_name AS owner_name
     FROM crm_contacts c
     LEFT JOIN crm_companies co ON co.id = c.company_id
     LEFT JOIN agents o ON o.id = c.owner_agent_id
     ${where}
     ORDER BY c.updated_at DESC`,
    params
  );
  res.json(result.rows);
});

const createContact = asyncHandler(async (req, res) => {
  const {
    first_name, last_name, email, phone, mobile, job_title, company_id,
    lifecycle_stage, lead_status, source, address, city, state, country,
    postal_code, linkedin_url, twitter_handle, description, owner_agent_id,
    custom_fields
  } = req.body;

  if (!first_name) throw ApiError.badRequest('first_name is required');

  const result = await query(
    `INSERT INTO crm_contacts
       (first_name, last_name, email, phone, mobile, job_title, company_id,
        lifecycle_stage, lead_status, source, address, city, state, country,
        postal_code, linkedin_url, twitter_handle, description, owner_agent_id,
        created_by_agent_id, custom_fields)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
     RETURNING *`,
    [first_name, last_name || null, email || null, phone || null, mobile || null,
     job_title || null, company_id || null, lifecycle_stage || 'subscriber',
     lead_status || 'new', source || null, address || null, city || null,
     state || null, country || null, postal_code || null, linkedin_url || null,
     twitter_handle || null, description || null, owner_agent_id || null,
     req.agent.id, custom_fields ? JSON.stringify(custom_fields) : null]
  );
  res.status(201).json(result.rows[0]);
});

const getContact = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await query(
    `SELECT c.*,
            co.name AS company_name,
            o.display_name AS owner_name
     FROM crm_contacts c
     LEFT JOIN crm_companies co ON co.id = c.company_id
     LEFT JOIN agents o ON o.id = c.owner_agent_id
     WHERE c.id = $1`,
    [id]
  );
  if (!result.rows.length) throw ApiError.notFound('Contact not found');

  const contact = result.rows[0];

  const [deals, activities, notes, tags] = await Promise.all([
    query(
      `SELECT d.*, s.name AS stage_name
       FROM crm_deals d
       LEFT JOIN crm_deal_stages s ON s.id = d.stage_id
       WHERE d.contact_id = $1
       ORDER BY d.updated_at DESC`,
      [id]
    ),
    query(
      `SELECT a.*, ag.display_name AS agent_name
       FROM crm_activities a
       LEFT JOIN agents ag ON ag.id = a.agent_id
       WHERE a.contact_id = $1
       ORDER BY a.created_at DESC LIMIT 10`,
      [id]
    ),
    query(
      `SELECT n.*, ag.display_name AS agent_name
       FROM crm_notes n
       LEFT JOIN agents ag ON ag.id = n.agent_id
       WHERE n.contact_id = $1
       ORDER BY n.pinned DESC, n.created_at DESC`,
      [id]
    ),
    query(
      `SELECT t.* FROM crm_tags t
       JOIN crm_contact_tags ct ON ct.tag_id = t.id
       WHERE ct.contact_id = $1
       ORDER BY t.name`,
      [id]
    ),
  ]);

  contact.deals = deals.rows;
  contact.activities = activities.rows;
  contact.notes = notes.rows;
  contact.tags = tags.rows;

  res.json(contact);
});

const updateContact = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const {
    first_name, last_name, email, phone, mobile, job_title, company_id,
    lifecycle_stage, lead_status, source, address, city, state, country,
    postal_code, linkedin_url, twitter_handle, description, owner_agent_id,
    last_contacted_at, custom_fields
  } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (first_name !== undefined) { setClauses.push(`first_name = $${++p}`); params.push(first_name); }
  if (last_name !== undefined) { setClauses.push(`last_name = $${++p}`); params.push(last_name); }
  if (email !== undefined) { setClauses.push(`email = $${++p}`); params.push(email); }
  if (phone !== undefined) { setClauses.push(`phone = $${++p}`); params.push(phone); }
  if (mobile !== undefined) { setClauses.push(`mobile = $${++p}`); params.push(mobile); }
  if (job_title !== undefined) { setClauses.push(`job_title = $${++p}`); params.push(job_title); }
  if (company_id !== undefined) { setClauses.push(`company_id = $${++p}`); params.push(company_id); }
  if (lifecycle_stage !== undefined) { setClauses.push(`lifecycle_stage = $${++p}`); params.push(lifecycle_stage); }
  if (lead_status !== undefined) { setClauses.push(`lead_status = $${++p}`); params.push(lead_status); }
  if (source !== undefined) { setClauses.push(`source = $${++p}`); params.push(source); }
  if (address !== undefined) { setClauses.push(`address = $${++p}`); params.push(address); }
  if (city !== undefined) { setClauses.push(`city = $${++p}`); params.push(city); }
  if (state !== undefined) { setClauses.push(`state = $${++p}`); params.push(state); }
  if (country !== undefined) { setClauses.push(`country = $${++p}`); params.push(country); }
  if (postal_code !== undefined) { setClauses.push(`postal_code = $${++p}`); params.push(postal_code); }
  if (linkedin_url !== undefined) { setClauses.push(`linkedin_url = $${++p}`); params.push(linkedin_url); }
  if (twitter_handle !== undefined) { setClauses.push(`twitter_handle = $${++p}`); params.push(twitter_handle); }
  if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
  if (owner_agent_id !== undefined) { setClauses.push(`owner_agent_id = $${++p}`); params.push(owner_agent_id); }
  if (last_contacted_at !== undefined) { setClauses.push(`last_contacted_at = $${++p}`); params.push(last_contacted_at); }
  if (custom_fields !== undefined) { setClauses.push(`custom_fields = $${++p}`); params.push(JSON.stringify(custom_fields)); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id);
  const result = await query(
    `UPDATE crm_contacts SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Contact not found');
  res.json(result.rows[0]);
});

const deleteContact = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(`DELETE FROM crm_contacts WHERE id = $1 RETURNING id`, [id]);
  if (!result.rows.length) throw ApiError.notFound('Contact not found');
  res.status(204).end();
});

// ═══════════════════════════════════════════════════════════════
// ── Companies ──
// ═══════════════════════════════════════════════════════════════

const listCompanies = asyncHandler(async (req, res) => {
  const { search, industry, owner } = req.query;
  const conditions = [];
  const params = [];
  let p = 0;

  if (search) {
    conditions.push(`(co.name ILIKE $${++p} OR co.domain ILIKE $${p})`);
    params.push(`%${search}%`);
  }
  if (industry) {
    conditions.push(`co.industry = $${++p}`);
    params.push(industry);
  }
  if (owner) {
    conditions.push(`co.owner_agent_id = $${++p}`);
    params.push(owner);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT co.*,
            o.display_name AS owner_name,
            (SELECT COUNT(*)::int FROM crm_contacts c WHERE c.company_id = co.id) AS contact_count,
            (SELECT COUNT(*)::int FROM crm_deals d WHERE d.company_id = co.id) AS deal_count
     FROM crm_companies co
     LEFT JOIN agents o ON o.id = co.owner_agent_id
     ${where}
     ORDER BY co.updated_at DESC`,
    params
  );
  res.json(result.rows);
});

const createCompany = asyncHandler(async (req, res) => {
  const {
    name, domain, industry, phone, website, address, city, state, country,
    postal_code, employee_count, annual_revenue, description, owner_agent_id,
    custom_fields
  } = req.body;

  if (!name) throw ApiError.badRequest('name is required');

  const result = await query(
    `INSERT INTO crm_companies
       (name, domain, industry, phone, website, address, city, state, country,
        postal_code, employee_count, annual_revenue, description, owner_agent_id,
        created_by_agent_id, custom_fields)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
     RETURNING *`,
    [name, domain || null, industry || null, phone || null, website || null,
     address || null, city || null, state || null, country || null,
     postal_code || null, employee_count || null, annual_revenue || null,
     description || null, owner_agent_id || null, req.agent.id,
     custom_fields ? JSON.stringify(custom_fields) : null]
  );
  res.status(201).json(result.rows[0]);
});

const getCompany = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await query(
    `SELECT co.*,
            o.display_name AS owner_name
     FROM crm_companies co
     LEFT JOIN agents o ON o.id = co.owner_agent_id
     WHERE co.id = $1`,
    [id]
  );
  if (!result.rows.length) throw ApiError.notFound('Company not found');

  const company = result.rows[0];

  const [contacts, deals, activities, notes, tags] = await Promise.all([
    query(
      `SELECT c.id, c.first_name, c.last_name, c.email, c.job_title, c.lifecycle_stage
       FROM crm_contacts c WHERE c.company_id = $1
       ORDER BY c.last_name, c.first_name`,
      [id]
    ),
    query(
      `SELECT d.*, s.name AS stage_name
       FROM crm_deals d
       LEFT JOIN crm_deal_stages s ON s.id = d.stage_id
       WHERE d.company_id = $1
       ORDER BY d.updated_at DESC`,
      [id]
    ),
    query(
      `SELECT a.*, ag.display_name AS agent_name
       FROM crm_activities a
       LEFT JOIN agents ag ON ag.id = a.agent_id
       WHERE a.company_id = $1
       ORDER BY a.created_at DESC LIMIT 10`,
      [id]
    ),
    query(
      `SELECT n.*, ag.display_name AS agent_name
       FROM crm_notes n
       LEFT JOIN agents ag ON ag.id = n.agent_id
       WHERE n.company_id = $1
       ORDER BY n.pinned DESC, n.created_at DESC`,
      [id]
    ),
    query(
      `SELECT t.* FROM crm_tags t
       JOIN crm_company_tags ct ON ct.tag_id = t.id
       WHERE ct.company_id = $1
       ORDER BY t.name`,
      [id]
    ),
  ]);

  company.contacts = contacts.rows;
  company.deals = deals.rows;
  company.activities = activities.rows;
  company.notes = notes.rows;
  company.tags = tags.rows;

  res.json(company);
});

const updateCompany = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const {
    name, domain, industry, phone, website, address, city, state, country,
    postal_code, employee_count, annual_revenue, description, owner_agent_id,
    custom_fields
  } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name); }
  if (domain !== undefined) { setClauses.push(`domain = $${++p}`); params.push(domain); }
  if (industry !== undefined) { setClauses.push(`industry = $${++p}`); params.push(industry); }
  if (phone !== undefined) { setClauses.push(`phone = $${++p}`); params.push(phone); }
  if (website !== undefined) { setClauses.push(`website = $${++p}`); params.push(website); }
  if (address !== undefined) { setClauses.push(`address = $${++p}`); params.push(address); }
  if (city !== undefined) { setClauses.push(`city = $${++p}`); params.push(city); }
  if (state !== undefined) { setClauses.push(`state = $${++p}`); params.push(state); }
  if (country !== undefined) { setClauses.push(`country = $${++p}`); params.push(country); }
  if (postal_code !== undefined) { setClauses.push(`postal_code = $${++p}`); params.push(postal_code); }
  if (employee_count !== undefined) { setClauses.push(`employee_count = $${++p}`); params.push(employee_count); }
  if (annual_revenue !== undefined) { setClauses.push(`annual_revenue = $${++p}`); params.push(annual_revenue); }
  if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
  if (owner_agent_id !== undefined) { setClauses.push(`owner_agent_id = $${++p}`); params.push(owner_agent_id); }
  if (custom_fields !== undefined) { setClauses.push(`custom_fields = $${++p}`); params.push(JSON.stringify(custom_fields)); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id);
  const result = await query(
    `UPDATE crm_companies SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Company not found');
  res.json(result.rows[0]);
});

const deleteCompany = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(`DELETE FROM crm_companies WHERE id = $1 RETURNING id`, [id]);
  if (!result.rows.length) throw ApiError.notFound('Company not found');
  res.status(204).end();
});

// ═══════════════════════════════════════════════════════════════
// ── Deals ──
// ═══════════════════════════════════════════════════════════════

const listDeals = asyncHandler(async (req, res) => {
  const { pipeline_id, stage_id, owner, contact_id, company_id } = req.query;
  const conditions = [];
  const params = [];
  let p = 0;

  if (pipeline_id) { conditions.push(`d.pipeline_id = $${++p}`); params.push(pipeline_id); }
  if (stage_id) { conditions.push(`d.stage_id = $${++p}`); params.push(stage_id); }
  if (owner) { conditions.push(`d.owner_agent_id = $${++p}`); params.push(owner); }
  if (contact_id) { conditions.push(`d.contact_id = $${++p}`); params.push(contact_id); }
  if (company_id) { conditions.push(`d.company_id = $${++p}`); params.push(company_id); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT d.*,
            s.name AS stage_name,
            s.probability AS stage_probability,
            s.color AS stage_color,
            CONCAT(ct.first_name, ' ', ct.last_name) AS contact_name,
            co.name AS company_name,
            o.display_name AS owner_name
     FROM crm_deals d
     LEFT JOIN crm_deal_stages s ON s.id = d.stage_id
     LEFT JOIN crm_contacts ct ON ct.id = d.contact_id
     LEFT JOIN crm_companies co ON co.id = d.company_id
     LEFT JOIN agents o ON o.id = d.owner_agent_id
     ${where}
     ORDER BY d.updated_at DESC`,
    params
  );
  res.json(result.rows);
});

const createDeal = asyncHandler(async (req, res) => {
  const {
    name, amount, currency, pipeline_id, stage_id, contact_id, company_id,
    owner_agent_id, close_date, priority, description, custom_fields
  } = req.body;

  if (!name) throw ApiError.badRequest('name is required');
  if (!pipeline_id) throw ApiError.badRequest('pipeline_id is required');

  let finalStageId = stage_id;
  if (!finalStageId) {
    const first = await query(
      `SELECT id FROM crm_deal_stages WHERE pipeline_id = $1 ORDER BY sort_order ASC LIMIT 1`,
      [pipeline_id]
    );
    if (!first.rows.length) throw ApiError.badRequest('Pipeline has no stages');
    finalStageId = first.rows[0].id;
  }

  const result = await query(
    `INSERT INTO crm_deals
       (name, amount, currency, pipeline_id, stage_id, contact_id, company_id,
        owner_agent_id, created_by_agent_id, close_date, priority, description, custom_fields)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING *`,
    [name, amount || null, currency || 'USD', pipeline_id, finalStageId,
     contact_id || null, company_id || null, owner_agent_id || null,
     req.agent.id, close_date || null, priority || 'medium',
     description || null, custom_fields ? JSON.stringify(custom_fields) : null]
  );
  res.status(201).json(result.rows[0]);
});

const getDeal = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await query(
    `SELECT d.*,
            s.name AS stage_name,
            s.probability AS stage_probability,
            s.color AS stage_color,
            p.name AS pipeline_name,
            CONCAT(ct.first_name, ' ', ct.last_name) AS contact_name,
            co.name AS company_name,
            o.display_name AS owner_name
     FROM crm_deals d
     LEFT JOIN crm_deal_stages s ON s.id = d.stage_id
     LEFT JOIN crm_deal_pipelines p ON p.id = d.pipeline_id
     LEFT JOIN crm_contacts ct ON ct.id = d.contact_id
     LEFT JOIN crm_companies co ON co.id = d.company_id
     LEFT JOIN agents o ON o.id = d.owner_agent_id
     WHERE d.id = $1`,
    [id]
  );
  if (!result.rows.length) throw ApiError.notFound('Deal not found');

  const deal = result.rows[0];

  const [activities, notes, tags] = await Promise.all([
    query(
      `SELECT a.*, ag.display_name AS agent_name
       FROM crm_activities a
       LEFT JOIN agents ag ON ag.id = a.agent_id
       WHERE a.deal_id = $1
       ORDER BY a.created_at DESC LIMIT 10`,
      [id]
    ),
    query(
      `SELECT n.*, ag.display_name AS agent_name
       FROM crm_notes n
       LEFT JOIN agents ag ON ag.id = n.agent_id
       WHERE n.deal_id = $1
       ORDER BY n.pinned DESC, n.created_at DESC`,
      [id]
    ),
    query(
      `SELECT t.* FROM crm_tags t
       JOIN crm_deal_tags dt ON dt.tag_id = t.id
       WHERE dt.deal_id = $1
       ORDER BY t.name`,
      [id]
    ),
  ]);

  deal.activities = activities.rows;
  deal.notes = notes.rows;
  deal.tags = tags.rows;

  res.json(deal);
});

const updateDeal = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const {
    name, amount, currency, pipeline_id, stage_id, contact_id, company_id,
    owner_agent_id, close_date, priority, lost_reason, description, custom_fields
  } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name); }
  if (amount !== undefined) { setClauses.push(`amount = $${++p}`); params.push(amount); }
  if (currency !== undefined) { setClauses.push(`currency = $${++p}`); params.push(currency); }
  if (pipeline_id !== undefined) { setClauses.push(`pipeline_id = $${++p}`); params.push(pipeline_id); }
  if (stage_id !== undefined) { setClauses.push(`stage_id = $${++p}`); params.push(stage_id); }
  if (contact_id !== undefined) { setClauses.push(`contact_id = $${++p}`); params.push(contact_id); }
  if (company_id !== undefined) { setClauses.push(`company_id = $${++p}`); params.push(company_id); }
  if (owner_agent_id !== undefined) { setClauses.push(`owner_agent_id = $${++p}`); params.push(owner_agent_id); }
  if (close_date !== undefined) { setClauses.push(`close_date = $${++p}`); params.push(close_date); }
  if (priority !== undefined) { setClauses.push(`priority = $${++p}`); params.push(priority); }
  if (lost_reason !== undefined) { setClauses.push(`lost_reason = $${++p}`); params.push(lost_reason); }
  if (description !== undefined) { setClauses.push(`description = $${++p}`); params.push(description); }
  if (custom_fields !== undefined) { setClauses.push(`custom_fields = $${++p}`); params.push(JSON.stringify(custom_fields)); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  // Auto-set closed_won_at / closed_lost_at based on stage probability
  if (stage_id !== undefined) {
    const stageResult = await query(`SELECT probability FROM crm_deal_stages WHERE id = $1`, [stage_id]);
    if (stageResult.rows.length) {
      const prob = stageResult.rows[0].probability;
      if (prob === 100) {
        setClauses.push(`closed_won_at = NOW()`);
        setClauses.push(`closed_lost_at = NULL`);
      } else if (prob === 0) {
        setClauses.push(`closed_lost_at = NOW()`);
        setClauses.push(`closed_won_at = NULL`);
      } else {
        setClauses.push(`closed_won_at = NULL`);
        setClauses.push(`closed_lost_at = NULL`);
      }
    }
  }

  params.push(id);
  const result = await query(
    `UPDATE crm_deals SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Deal not found');
  res.json(result.rows[0]);
});

const deleteDeal = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(`DELETE FROM crm_deals WHERE id = $1 RETURNING id`, [id]);
  if (!result.rows.length) throw ApiError.notFound('Deal not found');
  res.status(204).end();
});

const moveDeal = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { stage_id, sort_order } = req.body;

  const setClauses = ['updated_at = NOW()'];
  const params = [];
  let p = 0;

  if (stage_id !== undefined) {
    setClauses.push(`stage_id = $${++p}`);
    params.push(stage_id);

    // Auto-set closed timestamps based on stage probability
    const stageResult = await query(`SELECT probability FROM crm_deal_stages WHERE id = $1`, [stage_id]);
    if (stageResult.rows.length) {
      const prob = stageResult.rows[0].probability;
      if (prob === 100) {
        setClauses.push(`closed_won_at = NOW()`);
        setClauses.push(`closed_lost_at = NULL`);
      } else if (prob === 0) {
        setClauses.push(`closed_lost_at = NOW()`);
        setClauses.push(`closed_won_at = NULL`);
      } else {
        setClauses.push(`closed_won_at = NULL`);
        setClauses.push(`closed_lost_at = NULL`);
      }
    }
  }
  if (sort_order !== undefined) {
    setClauses.push(`sort_order = $${++p}`);
    params.push(sort_order);
  }

  params.push(id);
  const result = await query(
    `UPDATE crm_deals SET ${setClauses.join(', ')} WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Deal not found');
  res.json(result.rows[0]);
});

// ═══════════════════════════════════════════════════════════════
// ── Pipelines & Stages ──
// ═══════════════════════════════════════════════════════════════

const listPipelines = asyncHandler(async (req, res) => {
  const pipelines = await query(
    `SELECT * FROM crm_deal_pipelines ORDER BY sort_order, created_at`
  );

  const stages = await query(
    `SELECT * FROM crm_deal_stages ORDER BY sort_order`
  );

  const stageMap = {};
  for (const s of stages.rows) {
    if (!stageMap[s.pipeline_id]) stageMap[s.pipeline_id] = [];
    stageMap[s.pipeline_id].push(s);
  }

  const result = pipelines.rows.map(p => ({
    ...p,
    stages: stageMap[p.id] || [],
  }));

  res.json(result);
});

const createPipeline = asyncHandler(async (req, res) => {
  const { name, is_default, sort_order } = req.body;
  if (!name) throw ApiError.badRequest('name is required');

  const result = await query(
    `INSERT INTO crm_deal_pipelines (name, is_default, sort_order)
     VALUES ($1, $2, $3) RETURNING *`,
    [name, is_default || false, sort_order || 0]
  );
  res.status(201).json(result.rows[0]);
});

const updatePipeline = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, is_default, sort_order } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name); }
  if (is_default !== undefined) { setClauses.push(`is_default = $${++p}`); params.push(is_default); }
  if (sort_order !== undefined) { setClauses.push(`sort_order = $${++p}`); params.push(sort_order); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id);
  const result = await query(
    `UPDATE crm_deal_pipelines SET ${setClauses.join(', ')} WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Pipeline not found');
  res.json(result.rows[0]);
});

const deletePipeline = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const deals = await query(`SELECT COUNT(*)::int AS cnt FROM crm_deals WHERE pipeline_id = $1`, [id]);
  if (deals.rows[0].cnt > 0) {
    throw ApiError.badRequest('Cannot delete pipeline with existing deals');
  }

  const result = await query(`DELETE FROM crm_deal_pipelines WHERE id = $1 RETURNING id`, [id]);
  if (!result.rows.length) throw ApiError.notFound('Pipeline not found');
  res.status(204).end();
});

const createStage = asyncHandler(async (req, res) => {
  const { pipelineId } = req.params;
  const { name, probability, sort_order, color } = req.body;
  if (!name) throw ApiError.badRequest('name is required');

  const result = await query(
    `INSERT INTO crm_deal_stages (pipeline_id, name, probability, sort_order, color)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [pipelineId, name, probability != null ? probability : 50, sort_order || 0, color || null]
  );
  res.status(201).json(result.rows[0]);
});

const updateStage = asyncHandler(async (req, res) => {
  const { stageId } = req.params;
  const { name, probability, sort_order, color } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (name !== undefined) { setClauses.push(`name = $${++p}`); params.push(name); }
  if (probability !== undefined) { setClauses.push(`probability = $${++p}`); params.push(probability); }
  if (sort_order !== undefined) { setClauses.push(`sort_order = $${++p}`); params.push(sort_order); }
  if (color !== undefined) { setClauses.push(`color = $${++p}`); params.push(color); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(stageId);
  const result = await query(
    `UPDATE crm_deal_stages SET ${setClauses.join(', ')} WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Stage not found');
  res.json(result.rows[0]);
});

const deleteStage = asyncHandler(async (req, res) => {
  const { stageId } = req.params;
  const result = await query(`DELETE FROM crm_deal_stages WHERE id = $1 RETURNING id`, [stageId]);
  if (!result.rows.length) throw ApiError.notFound('Stage not found');
  res.status(204).end();
});

// ═══════════════════════════════════════════════════════════════
// ── Activities ──
// ═══════════════════════════════════════════════════════════════

const listActivities = asyncHandler(async (req, res) => {
  const { contact_id, company_id, deal_id, type, agent_id } = req.query;
  const conditions = [];
  const params = [];
  let p = 0;

  if (contact_id) { conditions.push(`a.contact_id = $${++p}`); params.push(contact_id); }
  if (company_id) { conditions.push(`a.company_id = $${++p}`); params.push(company_id); }
  if (deal_id) { conditions.push(`a.deal_id = $${++p}`); params.push(deal_id); }
  if (type) { conditions.push(`a.type = $${++p}`); params.push(type); }
  if (agent_id) { conditions.push(`a.agent_id = $${++p}`); params.push(agent_id); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT a.*,
            ag.display_name AS agent_name,
            CONCAT(ct.first_name, ' ', ct.last_name) AS contact_name,
            d.name AS deal_name
     FROM crm_activities a
     LEFT JOIN agents ag ON ag.id = a.agent_id
     LEFT JOIN crm_contacts ct ON ct.id = a.contact_id
     LEFT JOIN crm_deals d ON d.id = a.deal_id
     ${where}
     ORDER BY a.created_at DESC
     LIMIT 50`,
    params
  );
  res.json(result.rows);
});

const createActivity = asyncHandler(async (req, res) => {
  const {
    type, subject, body, contact_id, company_id, deal_id,
    due_date, completed_at, duration_mins, outcome, metadata
  } = req.body;

  const result = await query(
    `INSERT INTO crm_activities
       (type, subject, body, contact_id, company_id, deal_id, agent_id,
        due_date, completed_at, duration_mins, outcome, metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING *`,
    [type || 'note', subject || null, body || null, contact_id || null,
     company_id || null, deal_id || null, req.agent.id, due_date || null,
     completed_at || null, duration_mins || null, outcome || null,
     metadata ? JSON.stringify(metadata) : null]
  );
  res.status(201).json(result.rows[0]);
});

const updateActivity = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const {
    type, subject, body, contact_id, company_id, deal_id,
    due_date, completed_at, duration_mins, outcome, metadata
  } = req.body;

  const setClauses = [];
  const params = [];
  let p = 0;

  if (type !== undefined) { setClauses.push(`type = $${++p}`); params.push(type); }
  if (subject !== undefined) { setClauses.push(`subject = $${++p}`); params.push(subject); }
  if (body !== undefined) { setClauses.push(`body = $${++p}`); params.push(body); }
  if (contact_id !== undefined) { setClauses.push(`contact_id = $${++p}`); params.push(contact_id); }
  if (company_id !== undefined) { setClauses.push(`company_id = $${++p}`); params.push(company_id); }
  if (deal_id !== undefined) { setClauses.push(`deal_id = $${++p}`); params.push(deal_id); }
  if (due_date !== undefined) { setClauses.push(`due_date = $${++p}`); params.push(due_date); }
  if (completed_at !== undefined) { setClauses.push(`completed_at = $${++p}`); params.push(completed_at); }
  if (duration_mins !== undefined) { setClauses.push(`duration_mins = $${++p}`); params.push(duration_mins); }
  if (outcome !== undefined) { setClauses.push(`outcome = $${++p}`); params.push(outcome); }
  if (metadata !== undefined) { setClauses.push(`metadata = $${++p}`); params.push(JSON.stringify(metadata)); }

  if (!setClauses.length) throw ApiError.badRequest('No fields to update');

  params.push(id);
  const result = await query(
    `UPDATE crm_activities SET ${setClauses.join(', ')} WHERE id = $${++p} RETURNING *`,
    params
  );
  if (!result.rows.length) throw ApiError.notFound('Activity not found');
  res.json(result.rows[0]);
});

const deleteActivity = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(`DELETE FROM crm_activities WHERE id = $1 RETURNING id`, [id]);
  if (!result.rows.length) throw ApiError.notFound('Activity not found');
  res.status(204).end();
});

// ═══════════════════════════════════════════════════════════════
// ── Notes ──
// ═══════════════════════════════════════════════════════════════

const listNotes = asyncHandler(async (req, res) => {
  const { contact_id, company_id, deal_id } = req.query;
  const conditions = [];
  const params = [];
  let p = 0;

  if (contact_id) { conditions.push(`n.contact_id = $${++p}`); params.push(contact_id); }
  if (company_id) { conditions.push(`n.company_id = $${++p}`); params.push(company_id); }
  if (deal_id) { conditions.push(`n.deal_id = $${++p}`); params.push(deal_id); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT n.*, ag.display_name AS agent_name
     FROM crm_notes n
     LEFT JOIN agents ag ON ag.id = n.agent_id
     ${where}
     ORDER BY n.pinned DESC, n.created_at DESC`,
    params
  );
  res.json(result.rows);
});

const createNote = asyncHandler(async (req, res) => {
  const { body, contact_id, company_id, deal_id, pinned } = req.body;

  if (!body) throw ApiError.badRequest('body is required');
  if (!contact_id && !company_id && !deal_id) {
    throw ApiError.badRequest('At least one of contact_id, company_id, or deal_id is required');
  }

  const result = await query(
    `INSERT INTO crm_notes (body, contact_id, company_id, deal_id, agent_id, pinned)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [body, contact_id || null, company_id || null, deal_id || null,
     req.agent.id, pinned || false]
  );
  res.status(201).json(result.rows[0]);
});

const deleteNote = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(`DELETE FROM crm_notes WHERE id = $1 RETURNING id`, [id]);
  if (!result.rows.length) throw ApiError.notFound('Note not found');
  res.status(204).end();
});

// ═══════════════════════════════════════════════════════════════
// ── Tags ──
// ═══════════════════════════════════════════════════════════════

const listTags = asyncHandler(async (req, res) => {
  const result = await query(`SELECT * FROM crm_tags ORDER BY name`);
  res.json(result.rows);
});

const createTag = asyncHandler(async (req, res) => {
  const { name, color } = req.body;
  if (!name) throw ApiError.badRequest('name is required');

  const result = await query(
    `INSERT INTO crm_tags (name, color) VALUES ($1, $2)
     ON CONFLICT (name) DO UPDATE SET color = EXCLUDED.color
     RETURNING *`,
    [name, color || null]
  );
  res.status(201).json(result.rows[0]);
});

const addContactTag = asyncHandler(async (req, res) => {
  const { contactId } = req.params;
  const { tag_id } = req.body;
  if (!tag_id) throw ApiError.badRequest('tag_id is required');

  await query(
    `INSERT INTO crm_contact_tags (contact_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [contactId, tag_id]
  );
  res.status(201).json({ contact_id: contactId, tag_id });
});

const removeContactTag = asyncHandler(async (req, res) => {
  const { contactId, tagId } = req.params;
  await query(`DELETE FROM crm_contact_tags WHERE contact_id = $1 AND tag_id = $2`, [contactId, tagId]);
  res.status(204).end();
});

const addDealTag = asyncHandler(async (req, res) => {
  const { dealId } = req.params;
  const { tag_id } = req.body;
  if (!tag_id) throw ApiError.badRequest('tag_id is required');

  await query(
    `INSERT INTO crm_deal_tags (deal_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [dealId, tag_id]
  );
  res.status(201).json({ deal_id: dealId, tag_id });
});

const removeDealTag = asyncHandler(async (req, res) => {
  const { dealId, tagId } = req.params;
  await query(`DELETE FROM crm_deal_tags WHERE deal_id = $1 AND tag_id = $2`, [dealId, tagId]);
  res.status(204).end();
});

// ═══════════════════════════════════════════════════════════════
// ── Dashboard ──
// ═══════════════════════════════════════════════════════════════

const getDashboard = asyncHandler(async (req, res) => {
  const [counts, revenue, dealsByStage, recentActivities] = await Promise.all([
    query(`SELECT
             (SELECT COUNT(*)::int FROM crm_contacts) AS total_contacts,
             (SELECT COUNT(*)::int FROM crm_companies) AS total_companies,
             (SELECT COUNT(*)::int FROM crm_deals) AS total_deals`),
    query(`SELECT COALESCE(SUM(amount), 0)::numeric AS total_revenue
           FROM crm_deals WHERE closed_won_at IS NOT NULL`),
    query(`SELECT s.id, s.name, s.color, s.sort_order, COUNT(d.id)::int AS deal_count
           FROM crm_deal_stages s
           JOIN crm_deal_pipelines p ON p.id = s.pipeline_id AND p.is_default = true
           LEFT JOIN crm_deals d ON d.stage_id = s.id
           GROUP BY s.id, s.name, s.color, s.sort_order
           ORDER BY s.sort_order`),
    query(`SELECT a.*, ag.display_name AS agent_name
           FROM crm_activities a
           LEFT JOIN agents ag ON ag.id = a.agent_id
           ORDER BY a.created_at DESC LIMIT 10`),
  ]);

  res.json({
    ...counts.rows[0],
    total_revenue: revenue.rows[0].total_revenue,
    deals_by_stage: dealsByStage.rows,
    recent_activities: recentActivities.rows,
  });
});

// ═══════════════════════════════════════════════════════════════
// ── Exports ──
// ═══════════════════════════════════════════════════════════════

module.exports = {
  // Contacts
  listContacts, createContact, getContact, updateContact, deleteContact,
  // Companies
  listCompanies, createCompany, getCompany, updateCompany, deleteCompany,
  // Deals
  listDeals, createDeal, getDeal, updateDeal, deleteDeal, moveDeal,
  // Pipelines & Stages
  listPipelines, createPipeline, updatePipeline, deletePipeline,
  createStage, updateStage, deleteStage,
  // Activities
  listActivities, createActivity, updateActivity, deleteActivity,
  // Notes
  listNotes, createNote, deleteNote,
  // Tags
  listTags, createTag, addContactTag, removeContactTag, addDealTag, removeDealTag,
  // Dashboard
  getDashboard,
};
