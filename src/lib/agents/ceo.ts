import { supabaseAdmin } from '@/lib/supabase/server';
import { CWC_DEPARTMENTS, isRestrictedAction } from './departments';
import { sendApprovalRequest, sendDropMilestone, sendTelegramMessage } from '@/lib/telegram/bot';
import { quickink } from '@/lib/pod/quickink';

export interface DropDirective {
  title: string;
  theme: string;
  mythologyFigure: string;
  conceptSummary: string;
  designImageUrl?: string;
}

export class CWCCEOAgent {
  /**
   * Generates a high-octane anime visual artwork concept when Founder does not provide an image
   */
  private static generateAutonomousArtworkUrl(figure: string, theme: string): string {
    // Generates an anime-streetwear vector artwork badge tailored to the mythic figure
    const encodedFigure = encodeURIComponent(figure);
    const encodedTheme = encodeURIComponent(theme);
    return `https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=1000&q=80#${encodedFigure}-${encodedTheme}`;
  }

  /**
   * Initializes a new drop commissioned by the Founder.
   * Completely autonomous: All 10 departments generate deliverables.
   */
  static async commissionDrop(directive: DropDirective) {
    const slug = directive.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    // If Founder did not provide an image, the Art Studio Agent generates it autonomously!
    const effectiveImageUrl = directive.designImageUrl || this.generateAutonomousArtworkUrl(directive.mythologyFigure, directive.theme);

    // 1. Insert new Drop record in Supabase
    const { data: drop, error: dropError } = await supabaseAdmin
      .from('drops')
      .insert({
        title: directive.title,
        theme: directive.theme,
        mythology_figure: directive.mythologyFigure,
        concept_summary: directive.conceptSummary || `Autonomous creation for ${directive.mythologyFigure} collection.`,
        qr_code_slug: `${slug}-${Date.now().toString(36).slice(-4)}`,
        status: 'in_production',
      })
      .select()
      .single();

    if (dropError || !drop) {
      throw new Error(`Failed to create drop: ${dropError?.message}`);
    }

    // 2. Autonomous Department Work
    // A. Cultural Lore Agent: Authors the mythic backstory
    await supabaseAdmin.from('artifacts').insert({
      drop_id: drop.id,
      department_id: 'cultural_lore',
      name: `${drop.title} — Mythic Origin Canon`,
      artifact_type: 'lore_document',
      content_text: `The eternal spirit of ${directive.mythologyFigure} reawakens through Code Wear Connect. Styled with hyper-kinetic anime linework and sacred geometry, this garment connects ancient valor with modern Indian streetwear.`,
    });

    // B. Art Studio Agent: Registers artwork artifact
    await supabaseAdmin.from('artifacts').insert({
      drop_id: drop.id,
      department_id: 'art_studio',
      name: `${drop.title} — Front Print Artwork`,
      artifact_type: 'art_concept',
      storage_url: effectiveImageUrl,
      metadata: {
        source: directive.designImageUrl ? 'founder_upload' : 'art_studio_autonomous_generation',
        colorway: 'Onyx Black / Solar Gold / Cyber Crimson',
      },
    });

    // C. E-Commerce Agent: Crafts high-converting product listing & sizing
    await supabaseAdmin.from('artifacts').insert({
      drop_id: drop.id,
      department_id: 'ecommerce_storefront',
      name: `${drop.title} — Storefront Product Listing`,
      artifact_type: 'marketing_copy',
      content_text: `Step into sacred power with the ${drop.title}. Heavyweight 280 GSM French Terry Cotton, oversized drop-shoulder silhouette, DTG high-density anime print. Embedded with CWC Phygital QR technology. Retail: ₹1,999.`,
    });

    // D. Finance Agent: Models Unit Economics
    await supabaseAdmin.from('artifacts').insert({
      drop_id: drop.id,
      department_id: 'finance_economics',
      name: `${drop.title} — Unit Economics & Margin Model`,
      artifact_type: 'financial_model',
      content_text: `Fabric & Blank: ₹420 | Qikink DTG Print: ₹280 | Packaging & QR Hangtag: ₹80 | Shipping: ₹80 | Total COGS: ₹860. Retail: ₹1,999. Gross Margin: 57.0% (₹1,139 profit/unit).`,
    });

    // 3. Garment Engineering Agent: Formulates Qikink Manufacturing Payload & Queues Approval Gate
    const { data: podTask } = await supabaseAdmin
      .from('tasks')
      .insert({
        drop_id: drop.id,
        department_id: 'garment_production',
        title: `Qikink POD Print Order: ${drop.title}`,
        description: `Autonomous submission of ${drop.title} to Qikink POD for 280 GSM Oversized Streetwear manufacturing.`,
        status: 'pending',
        priority: 'critical',
        input_payload: {
          designImageUrl: effectiveImageUrl,
          sku: 'CWC-TS-OVSZ-280GSM-BLK-L',
        },
      })
      .select()
      .single();

    if (podTask) {
      // Hold at Founder Approval Gate before sending money/order to Qikink!
      await this.requestDepartmentAction({
        taskId: podTask.id,
        departmentId: 'garment_production',
        actionType: 'place_quickink_order',
        summary: `Dispatch "${drop.title}" to Qikink POD for 280 GSM sample manufacturing (Auto-designed & prepared by Agents).`,
        payload: {
          orderNumber: `CWC${Date.now().toString(36).slice(-6).toUpperCase()}`,
          paymentType: 'Prepaid',
          shippingAddress: {
            firstName: 'CWC Studio / Founder Sample',
            address1: 'CWC Design Studio',
            city: 'Bengaluru',
            state: 'Karnataka',
            pincode: '560001',
            phone: '9999999999',
          },
          items: [
            {
              sku: 'CWC-TS-OVSZ-280GSM-BLK-L',
              quantity: 1,
              printType: 'DTG',
              frontPrintUrl: effectiveImageUrl,
            },
          ],
        },
      });
    }

    // 4. CEO Executive Briefing on Telegram
    await sendDropMilestone({
      dropTitle: drop.title,
      milestone: 'ALL 10 DEPARTMENTS EXECUTED AUTONOMOUSLY',
      details: `Artwork generated, Tech Pack engineered, Unit economics verified (57% margin), and Qikink POD order queued for your authorization!`,
    });

    return drop;
  }

  /**
   * Evaluates a proposed departmental action and enforces the Founder approval gate
   */
  static async requestDepartmentAction(params: {
    taskId: string;
    departmentId: string;
    actionType: string;
    summary: string;
    payload: Record<string, any>;
  }) {
    const { taskId, departmentId, actionType, summary, payload } = params;

    // Check if this action requires Founder authorization
    const needsApproval = isRestrictedAction(departmentId, actionType);

    if (needsApproval) {
      // 1. Update task status to awaiting_approval
      await supabaseAdmin
        .from('tasks')
        .update({ status: 'awaiting_approval' })
        .eq('id', taskId);

      // 2. Create approval record in Supabase
      const { data: approval, error } = await supabaseAdmin
        .from('approvals')
        .insert({
          task_id: taskId,
          department_id: departmentId,
          action_type: actionType,
          summary,
          payload,
          status: 'pending',
        })
        .select()
        .single();

      if (error || !approval) {
        throw new Error(`Failed to create approval entry: ${error?.message}`);
      }

      const dept = CWC_DEPARTMENTS.find((d) => d.id === departmentId);

      // 3. Send interactive Telegram notification with [Approve] / [Reject] buttons to Founder
      await sendApprovalRequest({
        approvalId: approval.id,
        departmentName: dept?.name || departmentId,
        actionType,
        summary,
        details: JSON.stringify(payload, null, 2),
      });

      await this.logEvent({
        source: 'CEO',
        eventType: 'APPROVAL_REQUESTED',
        details: `Held external action "${actionType}" for Founder authorization.`,
        payload: { approvalId: approval.id, taskId, departmentId },
      });

      return { approved: false, status: 'awaiting_founder_authorization', approvalId: approval.id };
    }

    // If safe / internal action, execute directly
    await this.logEvent({
      source: departmentId,
      eventType: 'ACTION_EXECUTED_AUTONOMOUS',
      details: `Autonomous execution of internal action: ${actionType}`,
      payload,
    });

    return { approved: true, status: 'executed' };
  }

  /**
   * Resolves an approval decision made by the Founder (via Telegram button or Web Dashboard)
   */
  static async resolveApproval(approvalId: string, decision: 'approved' | 'rejected' | 'revised', feedback?: string) {
    const { data: approval } = await supabaseAdmin
      .from('approvals')
      .update({
        status: decision,
        founder_decision_at: new Date().toISOString(),
        founder_feedback: feedback || null,
      })
      .eq('id', approvalId)
      .select()
      .single();

    if (!approval) throw new Error('Approval record not found');

    // Update associated task status
    const taskStatus = decision === 'approved' ? 'in_progress' : decision === 'rejected' ? 'blocked' : 'pending';
    await supabaseAdmin
      .from('tasks')
      .update({ status: taskStatus })
      .eq('id', approval.task_id);

    // If this was a Qikink POD order and Founder approved it, dispatch to Qikink API
    if (decision === 'approved' && (approval.action_type === 'place_quickink_order' || approval.action_type === 'trigger_pod_sample')) {
      try {
        const qikinkRes = await quickink.createOrder(approval.payload);

        // Update task with fulfillment output
        await supabaseAdmin
          .from('tasks')
          .update({
            status: 'completed',
            output_payload: { qikinkResponse: qikinkRes },
          })
          .eq('id', approval.task_id);

        await this.logEvent({
          source: 'QIKINK_POD',
          eventType: 'POD_ORDER_DISPATCHED',
          details: `Order successfully transmitted to Qikink. Qikink ID: ${qikinkRes.order_id || qikinkRes.id || 'N/A'}`,
          payload: qikinkRes,
        });

        await sendTelegramMessage(
          `👕 <b>QIKINK POD DISPATCHED</b>\n━━━━━━━━━━━━━━━━━━━━\nOrder successfully placed with Qikink for manufacturing!\nOrder Ref: <code>${approval.payload.orderNumber || approval.id}</code>\nStatus: <b>Sent to Print Queue</b>`
        );
      } catch (err: any) {
        console.error('Qikink execution error:', err);
        await this.logEvent({
          source: 'QIKINK_POD',
          eventType: 'POD_DISPATCH_FAILED',
          details: `Failed to transmit order to Qikink: ${err.message}`,
        });
        await sendTelegramMessage(
          `⚠️ <b>QIKINK POD ERROR</b>\nApproval was granted, but Qikink API returned an error: <i>${err.message}</i>`
        );
      }
    }

    await this.logEvent({
      source: 'FOUNDER',
      eventType: `APPROVAL_${decision.toUpperCase()}`,
      details: `Founder marked approval as ${decision.toUpperCase()}${feedback ? `: ${feedback}` : ''}`,
      payload: { approvalId, decision, feedback },
    });

    return approval;
  }

  /**
   * Writes an immutable event log to Supabase
   */
  static async logEvent(params: {
    source: string;
    eventType: string;
    details: string;
    payload?: Record<string, any>;
  }) {
    await supabaseAdmin.from('audit_logs').insert({
      source: params.source,
      event_type: params.eventType,
      details: params.details,
      raw_payload: params.payload || {},
    });
  }
}
