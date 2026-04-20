/**
 * @param {string} userMessage
 * @param {object[]} products — nên truyền bản đã `normalizeProductRow` (ten_sp, _don_gia_ban, _photo_url, …)
 */
export async function askAI(userMessage, products) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": "Bearer YOUR_API_KEY",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `
Bạn là nhân viên bán hàng.

QUY TẮC:
- dùng giá final_price nếu có
- giải thích lý do giảm giá nếu có
- ưu tiên sản phẩm còn stock
- đề xuất 2-3 sản phẩm
`
        },
        {
          role: "user",
          content: `
Khách hỏi: ${userMessage}

SẢN PHẨM:
${JSON.stringify(products)}
`
        }
      ]
    })
  });

  const data = await res.json();
  return data.choices[0].message.content;
}