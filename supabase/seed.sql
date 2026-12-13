-- =============================================================================
-- seed.sql
-- Realistic sample local repair shop: FixPro Electronics Repair
-- Run in Supabase SQL Editor after 001_initial_schema.sql
-- =============================================================================

DO $$
DECLARE
  v_client_id UUID := '11111111-1111-4111-8111-111111111111';
BEGIN
  INSERT INTO public.clients (
    id,
    slug,
    business_name,
    tagline,
    industry,
    description,
    logo_url,
    hero_image_url,
    primary_color,
    phone_number,
    whatsapp_display_number,
    whatsapp_phone_number_id,
    address,
    google_maps_embed_url,
    business_hours,
    default_language,
    ai_tone,
    custom_system_instructions,
    is_active,
    monthly_message_limit,
    monthly_messages_used
  ) VALUES (
    v_client_id,
    'fixpro-electronics',
    'FixPro Electronics Repair',
    'Same-Day Phone, Laptop & Tablet Repairs — Backed by a 90-Day Warranty',
    'Electronics Repair',
    'Certified local technicians specializing in rapid iPhone, Samsung, MacBook, and iPad repairs using OEM-grade parts. Walk-ins welcome — most screen and battery replacements are completed in under 45 minutes.',
    NULL,
    'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1400&q=80',
    '#2563EB',
    '+1 (555) 234-8910',
    '15552348910',
    NULL,
    '742 Evergreen Plaza, Suite 104, Austin, TX 78701',
    'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3445.899416204037!2d-97.7430608!3d30.267153!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x8644b599a0cc032f%3A0x5d9b464bd469d57a!2sAustin%2C%20TX!5e0!3m2!1sen!2sus!4v1700000000000',
    '{"mon_fri": "9:00 AM - 7:00 PM", "sat": "10:00 AM - 5:00 PM", "sun": "Closed"}'::jsonb,
    'en',
    'friendly, concise, helpful, local-shop professional',
    'Always mention that walk-ins are welcome with no appointment needed. Remind customers that diagnostics are free if they proceed with the repair.',
    true,
    1500,
    12
  )
  ON CONFLICT (slug) DO UPDATE SET
    business_name = EXCLUDED.business_name,
    tagline = EXCLUDED.tagline,
    description = EXCLUDED.description,
    hero_image_url = EXCLUDED.hero_image_url,
    business_hours = EXCLUDED.business_hours;

  -- Clear existing sample child records for idempotency
  DELETE FROM public.services WHERE client_id = v_client_id;
  DELETE FROM public.faqs WHERE client_id = v_client_id;
  DELETE FROM public.reviews WHERE client_id = v_client_id;

  -- 8 Priced Services
  INSERT INTO public.services (
    client_id, name, category, description, price_type, price_min, price_max, currency, turnaround_time, warranty_info, is_featured, sort_order
  ) VALUES
    (
      v_client_id,
      'iPhone 15 / 15 Pro Screen Replacement',
      'Phone Repair',
      'Premium OLED display assembly replacement with True Tone calibration and dust-seal restoration.',
      'range', 169, 249, 'USD', '45 minutes', '90-day warranty', true, 1
    ),
    (
      v_client_id,
      'iPhone 13 / 14 Screen Replacement',
      'Phone Repair',
      'Crisp OEM-grade OLED screen replacement for cracked glass, dead pixels, or unresponsive touch.',
      'fixed', 129, NULL, 'USD', '35 minutes', '90-day warranty', true, 2
    ),
    (
      v_client_id,
      'Smartphone Battery Replacement',
      'Phone Repair',
      'Brand-new 0-cycle lithium-ion battery installation for iPhone, Samsung Galaxy, and Google Pixel.',
      'starting_at', 59, NULL, 'USD', '30 minutes', '90-day warranty', true, 3
    ),
    (
      v_client_id,
      'Charging Port Repair & Cleaning',
      'Phone Repair',
      'Ultrasonic port cleaning or full USB-C / Lightning charging flex replacement for loose or dead ports.',
      'range', 49, 89, 'USD', '45 minutes', '90-day warranty', false, 4
    ),
    (
      v_client_id,
      'Samsung Galaxy S23 / S24 Screen Replacement',
      'Phone Repair',
      'Original Samsung service-pack AMOLED screen and frame replacement.',
      'range', 199, 289, 'USD', '60 minutes', '90-day warranty', false, 5
    ),
    (
      v_client_id,
      'MacBook Screen Replacement (Air & Pro)',
      'Laptop Repair',
      'Full Retina / Liquid Retina display assembly replacement for M1, M2, and M3 MacBooks.',
      'starting_at', 349, NULL, 'USD', 'Same day – 24 hrs', '90-day warranty', true, 6
    ),
    (
      v_client_id,
      'Laptop Battery & Thermal Tune-Up',
      'Laptop Repair',
      'New battery installation plus internal fan cleaning and fresh thermal paste application.',
      'fixed', 119, NULL, 'USD', '2 hours', '90-day warranty', false, 7
    ),
    (
      v_client_id,
      'Water Damage & Motherboard Micro-Soldering',
      'Diagnostics & Data Recovery',
      'Ultrasonic board cleaning, corrosion removal, IC micro-soldering, and critical data recovery.',
      'custom_quote', NULL, NULL, 'USD', '24 – 48 hours', '60-day warranty', false, 8
    );

  -- 5 FAQs
  INSERT INTO public.faqs (client_id, question, answer) VALUES
    (
      v_client_id,
      'Do I need an appointment?',
      'No appointment is required! Walk-ins are welcome any time during business hours. Most phone screen and battery repairs are finished in 30–45 minutes while you wait.'
    ),
    (
      v_client_id,
      'Will I lose my photos or data during a repair?',
      'In 99% of screen, battery, and charging port repairs, your data stays completely untouched. We still recommend backing up your device before dropping it off when possible.'
    ),
    (
      v_client_id,
      'What does your 90-day warranty cover?',
      'Our 90-day warranty covers any manufacturing defects in the replacement parts or workmanship (such as touch issues or premature battery drain). It does not cover new drops, cracks, or liquid damage.'
    ),
    (
      v_client_id,
      'Do you charge for diagnostics?',
      'Basic diagnostics are completely free! For complex water-damage or motherboard inspections, a $35 bench fee applies—and is waived in full if you approve the repair.'
    ),
    (
      v_client_id,
      'Do you use original quality parts?',
      'Yes. We stock OEM-grade OLED/AMOLED screens and high-capacity 0-cycle batteries, and we test every device across a 15-point checklist before handing it back.'
    );

  -- 4 Reviews
  INSERT INTO public.reviews (client_id, author_name, rating, comment, review_date) VALUES
    (
      v_client_id,
      'Marcus Delgado',
      5,
      'Shattered my iPhone 15 Pro screen right before a flight. They quoted me accurately on chat, I walked in, and 40 minutes later it looked brand new.',
      '2 weeks ago'
    ),
    (
      v_client_id,
      'Sarah Chen',
      5,
      'Super transparent pricing—no surprise fees. Replaced my MacBook Air battery and cleaned the fans the same afternoon. Runs silent and cool now.',
      '1 month ago'
    ),
    (
      v_client_id,
      'David Al-Mansoor',
      5,
      'Thought my charging port was completely broken, turns out it just needed a proper cleaning and minor fix. Honest technicians who do not upsell.',
      '1 month ago'
    ),
    (
      v_client_id,
      'Elena Rostova',
      5,
      'Saved all my family photos from a water-damaged Samsung phone that another shop gave up on. Worth every penny and great communication on WhatsApp.',
      '2 months ago'
    );
END $$;
