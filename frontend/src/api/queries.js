// GraphQL 문장 모음
// 값은 문자열에 직접 넣지 않고 $변수로 넘긴다 (따옴표 깨짐 · 입력값이 쿼리를 바꾸는 문제 방지)

export const LIST_POSTS = `
  query ListPosts($limit: Int, $nextToken: String) {
    listPosts(limit: $limit, nextToken: $nextToken) {
      items { id name message createdAt }
      nextToken
    }
  }
`;

export const GET_STATS = `
  query GetStats {
    getStats { exp }
  }
`;

export const CREATE_POST = `
  mutation CreatePost($name: String!, $message: String!) {
    createPost(name: $name, message: $message) {
      post { id name message createdAt }
      stats { exp }
      trace { step detail }
    }
  }
`;
